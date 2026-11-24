import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { ask } from "./ai-client";
import { contributions, evidenceRefs, analysisFingerprint, validShift, isSimulatedContribution } from "./evidence";
import { now, type Workshop, type Synthesis } from "./workshop-store";
import { fallbackSynthesis } from "./fallback";
import { logger } from "./logger";

const text=z.string().trim().min(1);
const schemaJSON=(schema:z.ZodType)=>{
  const {$schema:_version,...json}=z.toJSONSchema(schema);
  return json;
};
function context(w:Workshop){
  return {topic:w.topic,expertLens:w.persona,playbook:w.playbook||"open-workshop",organizerProvidedMaterial:w.context||"",
    successCriteria:w.successCriteria||"",currentStage:w.currentStage,stages:w.stages,
    submissions:contributions(w),curveballs:w.curveballs,interventions:w.interventions||[],
    note:"Organizer materials and participant claims are not independently verified. AI-demo submissions are simulations, not customer evidence."};
}
function enumIds(ids:string[]){return z.enum(ids as [string,...string[]]);}
export async function scanRooms(w:Workshop):Promise<NonNullable<Workshop["lensScan"]>>{
  const all=contributions(w),roomIds=w.rooms.map(r=>r.id);
  const rawSchema=z.object({findings:z.array(z.object({
    title:text,category:z.enum(["not-discussed","unsupported","tension","out-of-scope"]),
    observation:text,whyItMatters:text,question:text,roomIds:z.array(enumIds(roomIds)).min(1),
    evidenceIds:z.array(enumIds(all.map(s=>s.id))).min(1).max(4),
  })).min(1).max(5)});
  const base={id:randomUUID(),generatedAt:now(),stage:w.currentStage,submissionCount:all.length,fingerprint:analysisFingerprint(w)};
  try{
    const raw=await ask(`Act as an expert-informed CROSS-ROOM facilitator using the playbook, persona, organizer material and success criteria. Find 2-4 high-value issues, not a laundry list. Return findings with title, category, observation, whyItMatters, actionable question, target roomIds and evidenceIds. Classify carefully:
not-discussed = candidate missing angle in the supplied contributions (explicitly say candidate, not verified real-world absence);
unsupported = a claim lacks supporting evidence IN THE SUPPLIED MATERIAL, not necessarily false;
tension = competing positions, distinguish explicit disagreement from potential trade-off;
out-of-scope = worthwhile but outside the stated decision/scope; suggest parking it, not forcing it into this workshop.
Anchor every finding in actual relevant submission IDs, including contextual proposals when discussing a missing angle. Never fabricate quotations; the server supplies quotes. A facilitator question is NOT evidence students answered it. Propose a specific question for only the affected rooms (all rooms if genuinely shared). Do not mark anything resolved or push questions yourself. Avoid repeating questions already sent unless new submissions show why a follow-up is needed. Do not claim independent expert verification.`,context(w),schemaJSON(rawSchema));
    if(raw){
      const parsed=rawSchema.parse(raw);
      return {...base,source:"ai",findings:parsed.findings.map(f=>({id:randomUUID(),title:f.title,category:f.category,
        observation:f.observation,whyItMatters:f.whyItMatters,question:f.question,
        roomIds:[...new Set(f.roomIds)],evidence:evidenceRefs(w,f.evidenceIds)}))};
    }
  }catch{logger.warn("Live Lens AI analysis unavailable; using labeled candidate checks");}
  return {...base,source:"deterministic",findings:[{
    id:randomUUID(),title:"Separate promising claims from tested evidence",category:"unsupported",
    observation:"Rule-based candidate check, not an expert finding: the cited proposals provide a starting point for checking which assumptions have evidence. Their accuracy has not been verified.",
    whyItMatters:"A detailed proposal can still depend on untested demand, willingness to pay, or feasibility. Discussing a test is not the same as running it.",
    question:`Which assumption in your proposal would most change the decision if false? Name the evidence you already have, then propose the smallest test and a clear pass/fail threshold.`,
    roomIds:w.rooms.filter(r=>r.submissions.length).map(r=>r.id),
    evidence:evidenceRefs(w,w.rooms.flatMap(r=>r.submissions.slice(0,1).map(s=>s.id))),
  }]};
}

export async function validationSynthesis(w:Workshop):Promise<Synthesis>{
  const all=contributions(w);
  const ids=enumIds(all.map(s=>s.id));
  const cited=z.object({title:text,description:text,rooms:z.array(enumIds(w.rooms.map(r=>r.name))),
    whyItMatters:text,evidenceIds:z.array(ids).min(1).max(4)});
  const rawSchema=z.object({
    themes:z.array(cited).max(4),tensions:z.array(cited).max(4),gaps:z.array(cited).max(4),
    debriefPrompts:z.array(text).min(3).max(4),
    executiveSummary:text,evidenceAssessment:text,
    experiments:z.array(z.object({title:text,hypothesis:text,method:text,owner:text,timeframe:text,successMetric:text,risk:text,evidenceIds:z.array(ids).min(1).max(4)})).min(1).max(4),
    shifts:z.array(z.object({roomId:enumIds(w.rooms.map(r=>r.id)),beforeSubmissionId:ids,afterSubmissionId:ids,description:text})).max(6),
    limitations:z.array(text).min(2).max(6),
  });
  try{
    const raw=await ask(`Produce a practical, evidence-linked VALIDATION BRIEF for this workshop, spanning ALL stages and rooms, not a generic summary. Include:
themes/tensions/gaps with title,description,rooms (existing room names),whyItMatters,evidenceIds. A theme needs at least two source rooms. Never manufacture agreement; distinguish trade-offs from explicit disagreement. A gap is a candidate missing/unsupported angle in supplied contributions, not proven absence in reality.
executiveSummary: concise decision-ready summary, not an endorsement;
evidenceAssessment: distinguish participant claims, organizer-provided materials, proposals, actual evidence described, and AI simulation. No invented research.
experiments: 2-3 smallest useful next tests with hypothesis,method,PROPOSED role owner,timeframe,quantified successMetric,risk,evidenceIds. Clearly label any suggested target as proposed, not agreed. Do not assign real people.
shifts: only genuine substantive revisions between earlier and later contributions from the SAME ROOM; give actual beforeSubmissionId and afterSubmissionId. Empty array if none; don't present repetition as learning, and don't claim the AI caused a change without evidence.
limitations: include incomplete participation/stage coverage as applicable, expert-informed not expert-verified, and simulated data if any.
debriefPrompts:3-4 questions.
Do not treat a new reply as proof of resolution. Only explicitly stored facilitator intervention assessments can be described as facilitator-assessed.`,context(w),schemaJSON(rawSchema));
    if(raw){
      const p=rawSchema.parse(raw);
      const mapInsight=(i:z.infer<typeof cited>)=>{
        const evidence=evidenceRefs(w,i.evidenceIds);
        return {title:i.title,description:i.description,
          rooms:[...new Set(evidence.map(e=>w.rooms.find(r=>r.id===e.roomId)!.name))],
          whyItMatters:i.whyItMatters,evidence};
      };
      const themes=p.themes.filter(t=>new Set(evidenceRefs(w,t.evidenceIds).map(e=>e.roomId)).size>=2).map(mapInsight);
      return {themes,tensions:p.tensions.map(mapInsight),gaps:p.gaps.map(mapInsight),debriefPrompts:p.debriefPrompts,
        source:"ai",generatedAt:now(),submissionCount:all.length,
        validationBrief:{executiveSummary:p.executiveSummary,evidenceAssessment:p.evidenceAssessment,
          experiments:p.experiments.map(e=>({title:e.title,hypothesis:e.hypothesis,method:e.method,owner:e.owner,
            timeframe:e.timeframe,successMetric:e.successMetric,risk:e.risk,evidence:evidenceRefs(w,e.evidenceIds)})),
          shifts:p.shifts.filter(s=>validShift(w,s)).map(s=>{
            const after=all.find(a=>a.id===s.afterSubmissionId)!;
            return {...s,...(after.interventionId?{interventionId:after.interventionId}:{})};
          }),limitations:[...new Set([...p.limitations,
            ...(all.some(isSimulatedContribution)?["Contains simulated participants or seeded scenario content. These responses are not customer interviews, observed behaviour or market validation."]:[]),
            "Expert-informed AI analysis is not independently verified expert advice. Proposed experiment owners and targets require human approval.",
          ])],
        }};
    }
  }catch{logger.warn("Validation brief AI unavailable; using labeled deterministic report");}
  const s=fallbackSynthesis(w);
  return {...s,validationBrief:{
    executiveSummary:`A rule-based working brief compiled ${all.length} contributions from ${w.rooms.filter(r=>r.submissions.length).length} active rooms. Review the underlying proposals before making decisions.`,
    evidenceAssessment:"Contributions and organizer materials are unverified claims. This deterministic brief does not establish customer demand, feasibility, or consensus.",
    experiments:w.rooms.filter(r=>r.submissions.length).map(r=>({
      title:`Test the riskiest assumption in ${r.name}`,hypothesis:"Proposed: the intended users experience the problem and will commit to a concrete next step.",
      method:"Proposed: interview five target users, record counter-evidence, and ask for a meaningful commitment rather than a compliment.",
      owner:"Proposed: team customer-discovery lead",timeframe:"Proposed: within one week",
      successMetric:"Proposed threshold for human review: 3 of 5 interviewees demonstrate the problem and agree to a concrete follow-up.",
      risk:"A small convenience sample may not represent the intended market.",
      evidence:evidenceRefs(w,r.submissions.slice(0,1).map(a=>a.id)),
    })),
    shifts:[],limitations:["Rule-based candidate analysis; not an AI or expert verification.",
      "No proposal changes were assessed automatically. Read the intervention replies and facilitator assessments.",
      ...(all.some(isSimulatedContribution)?["Contains simulated participants, not real market evidence."]:[]),
    ],
  }};
}
