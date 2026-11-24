import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { GenerateWorkshopOutputResponse } from "@workspace/api-zod";
import { ask } from "./ai-client";
import { contributions,evidenceRefs,analysisFingerprint,isSimulatedContribution } from "./evidence";
import { generateWorkshopSynthesis } from "./workshop-report";
import { now,type Workshop,type Synthesis } from "./workshop-store";
import { validateFlowStructure } from "./flow-structure";
import { logger } from "./logger";
import { fallbackOutputDocument,contributorRecord } from "./output-fallback";

export type SavedOutput=z.infer<typeof GenerateWorkshopOutputResponse>;
export type OutputFormat=SavedOutput["format"];
const instructions={
  "meeting-minutes":`Write meeting minutes from supplied discussion, not a hypothetical meeting. Include clearly separated sections titled "Key discussion points", "Recorded decisions", and "Action items and open follow-up". Explicitly state if no decision or action was agreed. The server lists rooms/contributor labels, so do not invent attendees. nextSteps must report only explicitly stated action items; use "Not assigned" and "Not agreed" for missing owner/timeframe. Suggested work is not an agreed action.`,
  "technical-docs":`Write technical documentation grounded in the actual discussion and topic. Include "System / problem overview", "Requirements and architecture notes", "Constraints", "Open technical questions", and "Edge cases". Do not invent technologies, implemented systems, specifications or decisions. Distinguish proposed design from agreed requirements; explicitly identify insufficient detail rather than filling it in. nextSteps may be empty or clearly labeled proposed clarifications, with unassigned ownership.`,
} as const;
export async function generateOutput(w:Workshop,format:OutputFormat):Promise<SavedOutput>{
  const all=contributions(w),text=z.string().trim().min(1),ids=z.enum(all.map(s=>s.id) as [string,...string[]]);
  const refs=z.array(ids).min(1).max(4);
  const base={id:randomUUID(),format,fingerprint:analysisFingerprint(w),generatedAt:now(),submissionCount:all.length,stale:false};
  const limitations=[
    "Expert-informed analysis is not independently verified professional advice. Source claims and imported notes are unverified.",
    ...(all.some(isSimulatedContribution)?["Includes simulated contributions, not real participant testimony or research."]:[]),
    ...(all.some(s=>s.source==="voice")?["Automatic room transcripts may contain errors and do not identify individual speakers."]:[]),
  ];
  if(format==="adaptive"){
    const analysis=await generateWorkshopSynthesis(w);
    return {...base,source:analysis.source,analysis};
  }
  const context={title:w.title,topic:w.topic,goal:w.successCriteria,background:w.context,persona:w.persona,
    stages:w.stages,currentStage:w.currentStage,submissions:all,interventions:w.interventions,curveballs:w.curveballs};
  const json=(schema:z.ZodType)=>{const {$schema:_v,...result}=z.toJSONSchema(schema);return result;};
  const cited=z.object({title:text,description:text,whyItMatters:text,evidenceIds:refs});
  try{
    if(format==="standard"){
      const schema=z.object({themes:z.array(cited).max(5),tensions:z.array(cited).max(5),gaps:z.array(cited).max(5),debriefPrompts:z.array(text).min(3).max(4)});
      const raw=await ask(`Produce a STANDARD WORKSHOP & GAP SUMMARY for any topic. Return converging themes (at least two rooms per theme), tensions/trade-offs (separate actual disagreement from potential trade-off), blind spots/gaps (candidate important angles not addressed in supplied discussion; explain why each matters), and 3-4 recommended debrief prompts. Cite only actual evidenceIds, with quotations supplied by the server. Do not treat questions as answered, claims as verified, or proposals as agreement. Consider all stages, not only the first.`,context,json(schema));
      if(raw){
        const p=schema.parse(raw);
        const map=(item:z.infer<typeof cited>)=>{
          const evidence=evidenceRefs(w,item.evidenceIds);
          return {title:item.title,description:item.description,whyItMatters:item.whyItMatters,evidence,
            rooms:[...new Set(evidence.map(e=>w.rooms.find(r=>r.id===e.roomId)!.name))]};
        };
        const analysis:Synthesis={source:"ai",generatedAt:base.generatedAt,submissionCount:all.length,
          themes:p.themes.filter(i=>new Set(evidenceRefs(w,i.evidenceIds).map(e=>e.roomId)).size>=2).map(map),
          tensions:p.tensions.map(map),gaps:p.gaps.map(map),debriefPrompts:p.debriefPrompts};
        return {...base,source:"ai",analysis};
      }
    }else if(format==="flowchart"){
      const node=z.object({id:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,35}$/),label:text.max(90),detail:text.max(1400),evidenceIds:z.array(ids).max(4)});
      const schema=z.object({title:text,executiveSummary:text,nodes:z.array(node).min(2).max(14),
        edges:z.array(z.object({from:text,to:text,label:z.string().max(60)})).min(1).max(20),limitations:z.array(text).min(1).max(5)});
      const raw=await ask(`Turn this brainstorming discussion into a concise visual node-and-branch FLOWCHART. Use 2-14 nodes and connected directed acyclic edges, exactly one root, unique simple IDs n1,n2,...; reference existing node IDs in from/to. Organize actual ideas, alternatives, tensions and open questions. Label proposed next steps as proposals, not commitments. No invented causal sequence or agreed decisions. Root may have no evidenceIds; every idea branch needs actual supporting evidenceIds. Label max90characters; detail concise. All quotations are supplied by server.`,context,json(schema));
      if(raw){
        const p=schema.parse(raw);validateFlowStructure(p);
        // A category node may inherit actual supporting sources from its descendants.
        const supporting=(id:string):string[]=>{
          const node=p.nodes.find(n=>n.id===id)!;
          return [...new Set([...node.evidenceIds,...p.edges.filter(e=>e.from===id).flatMap(e=>supporting(e.to))])].slice(0,4);
        };
        for(const n of p.nodes)if(!n.evidenceIds.length)n.evidenceIds=supporting(n.id);
        if(p.nodes.some(n=>!n.evidenceIds.length))throw new Error("Unsupported flow branches");
        const flowchart={nodes:p.nodes.map(n=>({id:n.id,label:n.label,detail:n.detail,evidence:evidenceRefs(w,n.evidenceIds)})),edges:p.edges};
        return {...base,source:"ai",flowchart,document:{title:p.title,executiveSummary:p.executiveSummary,sections:[],nextSteps:[],limitations:[...p.limitations,...limitations]}};
      }
    }else{
      const headings=format==="meeting-minutes"
        ?["Key discussion points","Recorded decisions","Action items and open follow-up"] as const
        :["System / problem overview","Requirements and architecture notes","Constraints","Open technical questions","Edge cases"] as const;
      const schema=z.object({title:text,executiveSummary:text,
        sections:z.array(z.object({heading:z.enum(headings),body:text,evidenceIds:refs})).length(headings.length),
        nextSteps:z.array(z.object({action:text,owner:text,timeframe:text,evidenceIds:refs})).max(8),
        limitations:z.array(text).min(1).max(5)});
      const raw=await ask(instructions[format]+` Return each required section heading exactly once, using source evidenceIds, and preserve uncertain/missing details explicitly.`,context,json(schema));
      if(raw){
        const p=schema.parse(raw);
        if(new Set(p.sections.map(s=>s.heading)).size!==headings.length)throw new Error("Missing report sections");
        const sections=p.sections.map(s=>({heading:s.heading,body:s.body,evidence:evidenceRefs(w,s.evidenceIds)}));
        if(format==="meeting-minutes")sections.unshift({
          heading:"Attendees / rooms" as typeof sections[number]["heading"],
          body:contributorRecord(w),
          evidence:[],
        });
        return {...base,source:"ai",document:{title:p.title,executiveSummary:p.executiveSummary,sections,
          nextSteps:p.nextSteps.map(n=>({action:n.action,owner:n.owner,timeframe:n.timeframe,evidence:evidenceRefs(w,n.evidenceIds)})),
          limitations:[...new Set([...p.limitations,...limitations])]}};
      }
    }
  }catch(error){
    logger.warn({format,reason:error instanceof z.ZodError?"Output schema validation failed":error instanceof Error&&/^(Flow |Invalid flow|Unsupported flow|Missing report)/.test(error.message)?error.message:"Provider or output validation failed"},
      "Format-specific AI output unavailable; using labeled source excerpts");
  }
  const active=w.rooms.filter(r=>r.submissions.length);
  const document=fallbackOutputDocument(w,format,limitations);
  if(format==="standard")return {...base,source:"deterministic",document,analysis:{
    source:"deterministic",generatedAt:base.generatedAt,submissionCount:all.length,themes:[],tensions:[],gaps:[{
      title:"Perspective coverage needs a human check",
      description:"Candidate review question, not a detected omission: whose perspective or evidence should the rooms check before proceeding?",
      whyItMatters:"The rule-based generator cannot verify that important stakeholders or risks were addressed.",
      rooms:active.map(r=>r.name),evidence:evidenceRefs(w,all.slice(-2).map(s=>s.id)),
    }],
    debriefPrompts:["Which ideas appear in more than one room?","Where is there actual disagreement rather than a different emphasis?","Which perspective or evidence should be checked next?"],
  }};
  if(format==="flowchart"){
    const nodes=[{id:"root",label:w.topic.slice(0,90),detail:w.topic,evidence:[] as ReturnType<typeof evidenceRefs>}];
    const edges:{from:string;to:string;label:string}[]=[];
    for(const [i,room] of active.entries()){
      const id=`room${i}`;
      nodes.push({id,label:room.name,detail:"Source contributions; no inferred agreement.",evidence:evidenceRefs(w,room.submissions.slice(0,1).map(s=>s.id))});
      edges.push({from:"root",to:id,label:"room"});
      const s=room.submissions.at(-1)!;
      nodes.push({id:`idea${i}`,label:s.content.slice(0,90),detail:s.content.slice(0,1400),evidence:evidenceRefs(w,[s.id])});
      edges.push({from:id,to:`idea${i}`,label:"recorded idea"});
    }
    return {...base,source:"deterministic",document,flowchart:{nodes,edges}};
  }
  return {...base,source:"deterministic",document};
}
