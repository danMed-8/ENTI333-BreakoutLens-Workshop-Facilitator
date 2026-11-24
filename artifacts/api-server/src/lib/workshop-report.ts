import { z } from "zod/v4";
import { ask } from "./ai-client";
import { now, type Workshop, type Synthesis } from "./workshop-store";
import { contributions, evidenceRefs, isSimulatedContribution } from "./evidence";
import { validationSynthesis } from "./intelligence";
import { logger } from "./logger";

export function chooseReportFormat(w:Pick<Workshop,"reportFormat"|"topic"|"title"|"successCriteria"|"playbook">){
  if(w.reportFormat&&w.reportFormat!=="auto")return w.reportFormat;
  if(w.playbook==="venture-validation")return "validation-brief" as const;
  const purpose=`${w.title} ${w.topic} ${w.successCriteria||""}`;
  if(/research|literature|hypothes|investigat|study findings/i.test(purpose))return "research" as const;
  if(/decid|decision|choose|select|which option|recommendation|whether/i.test(purpose))return "decision" as const;
  if(/action plan|implementation|delivery plan|project plan|assign tasks/i.test(purpose))return "action-plan" as const;
  return "brainstorm" as const;
}
const LABELS={"brainstorm":"Brainstorming recap","decision":"Decision brief","research":"Research discussion summary","action-plan":"Action plan","validation-brief":"Validation brief"} as const;
export async function generateWorkshopSynthesis(w:Workshop):Promise<Synthesis>{
  const preferred=chooseReportFormat(w),all=contributions(w);
  if(preferred==="validation-brief"){
    const s=await validationSynthesis(w),b=s.validationBrief!;
    return {...s,report:{format:"validation-brief",title:LABELS[preferred],executiveSummary:b.executiveSummary,
      sections:[{heading:"Evidence and assumptions",body:b.evidenceAssessment,evidence:[]},
        ...b.experiments.map(e=>({heading:e.title,
          body:`Hypothesis: ${e.hypothesis}\nProposed test: ${e.method}\nProposed owner: ${e.owner}\nTimeframe: ${e.timeframe}\nSuccess criterion: ${e.successMetric}\nRisk: ${e.risk}`,evidence:e.evidence}))],
      nextSteps:b.experiments.map(e=>({action:e.method,owner:`Proposed: ${e.owner}`,timeframe:e.timeframe,evidence:e.evidence})),limitations:b.limitations}};
  }
  const text=z.string().trim().min(1),ids=z.enum(all.map(s=>s.id) as [string,...string[]]);
  const refs=z.array(ids).min(1).max(4);
  const cited=z.object({title:text,description:text,whyItMatters:text,evidenceIds:refs});
  const rawSchema=z.object({
    format:z.enum(["brainstorm","decision","research","action-plan"]),
    title:text,executiveSummary:text,
    sections:z.array(z.object({heading:text,body:text,evidenceIds:refs})).min(2).max(6),
    nextSteps:z.array(z.object({action:text,owner:text,timeframe:text,evidenceIds:refs})).max(5),
    themes:z.array(cited).max(4),tensions:z.array(cited).max(4),gaps:z.array(cited).max(4),
    debriefPrompts:z.array(text).min(3).max(4),limitations:z.array(text).min(1).max(6),
  });
  try{
    const {$schema:_version,...jsonSchema}=z.toJSONSchema(rawSchema);
    const raw=await ask(`Summarize an ANY-TOPIC workshop, not a startup template. The report must match the actual topic, goals and discussion. Requested format: ${w.reportFormat||"auto"}; suggested purpose: ${preferred}.
If the requested format is auto, choose the best format (brainstorm, decision, research or action-plan). If explicitly chosen, use that exact format.
Brainstorm: organize ideas into meaningful clusters, promising directions, alternatives and open questions; do not invent a final decision.
Decision: show decision to make, options, criteria, trade-offs, any actual agreement and unresolved choices; a suggested recommendation is NOT an agreed decision.
Research: summarize hypotheses, competing interpretations, evidence mentioned and unanswered questions; do not invent studies, facts or citations.
Action-plan: show workstreams, sequencing, dependencies, risks and follow-up actions.
Choose 2-5 useful section headings specific to this topic. No startup/market/customer/experiment jargon unless relevant to the actual discussion. Preserve uncertainty and disagreement. For every section and insight include actual relevant submission IDs; the server supplies quotations.
Next steps may be empty if none are justified. If you propose next steps rather than report agreement, label the action and any owner/timeframe as proposed; use "Not assigned" or "Not agreed" instead of inventing commitments.
Themes require evidence from at least two rooms. Tensions must separate explicit disagreement from potential trade-off. Gaps are candidate angles missing from the supplied discussion, not proof of real-world absence. Include 3-4 useful debrief questions.
Voice entries are imperfect room-microphone transcripts, not verified speaker identities. Do not infer individual participation from shared microphones. Clearly disclose AI/synthetic submissions if present. All provided context is unverified unless explicitly substantiated. Never treat a facilitator question as proof the participants addressed it.`,{
      title:w.title,topic:w.topic,purpose:w.successCriteria,organizerMaterial:w.context,expertLens:w.persona,
      stages:w.stages,currentStage:w.currentStage,submissions:all,interventions:w.interventions||[],curveballs:w.curveballs,
    },jsonSchema);
    if(raw){
      const p=rawSchema.parse(raw);
      const insight=(i:z.infer<typeof cited>)=>{
        const evidence=evidenceRefs(w,i.evidenceIds);
        return {title:i.title,description:i.description,whyItMatters:i.whyItMatters,evidence,
          rooms:[...new Set(evidence.map(e=>w.rooms.find(r=>r.id===e.roomId)!.name))]};
      };
      const limitations=[...p.limitations,"Expert-informed AI synthesis is not independently verified expert advice.",
        ...(all.some(isSimulatedContribution)?["Includes simulated contributions, not real participant testimony or research."]:[]),
        ...(all.some(s=>s.source==="voice")?["Room audio is machine-transcribed and may contain errors. Speakers are not individually identified."]:[]),
      ];
      return {source:"ai",generatedAt:now(),submissionCount:all.length,
        themes:p.themes.filter(i=>new Set(evidenceRefs(w,i.evidenceIds).map(e=>e.roomId)).size>=2).map(insight),
        tensions:p.tensions.map(insight),gaps:p.gaps.map(insight),debriefPrompts:p.debriefPrompts,
        report:{format:w.reportFormat&&w.reportFormat!=="auto"?preferred:p.format,title:p.title,executiveSummary:p.executiveSummary,
          sections:p.sections.map(s=>({heading:s.heading,body:s.body,evidence:evidenceRefs(w,s.evidenceIds)})),
          nextSteps:p.nextSteps.map(n=>({action:n.action,owner:n.owner,timeframe:n.timeframe,evidence:evidenceRefs(w,n.evidenceIds)})),
          limitations:[...new Set(limitations)]}};
    }
  }catch{logger.warn("Topic-adaptive summary unavailable; using labeled source excerpts");}
  return {source:"deterministic",generatedAt:now(),submissionCount:all.length,themes:[],tensions:[],gaps:[],
    debriefPrompts:["Which ideas best address the session's purpose?","Where do the rooms disagree or need more evidence?","What should happen next, and what remains undecided?"],
    report:{format:preferred,title:LABELS[preferred],
      executiveSummary:`A source-excerpt recap of ${all.length} contributions across ${w.rooms.filter(r=>r.submissions.length).length} active rooms. AI synthesis was unavailable; no consensus or decisions have been inferred.`,
      sections:w.rooms.filter(r=>r.submissions.length).map(r=>({
        heading:r.name,body:r.submissions.slice(-4).map(s=>`${s.contributor}: ${s.content}`).join("\n\n"),
        evidence:evidenceRefs(w,r.submissions.slice(-4).map(s=>s.id)),
      })),nextSteps:[],limitations:["Deterministic source excerpts, not an AI-generated thematic analysis.",
        "No owners, decisions or follow-up commitments were inferred.",
        ...(all.some(isSimulatedContribution)?["Includes simulated contributions, not real participant testimony."]:[]),
        ...(all.some(s=>s.source==="voice")?["Automatic transcripts may contain errors; shared microphones do not identify speakers."]:[]),
      ]}};
}
