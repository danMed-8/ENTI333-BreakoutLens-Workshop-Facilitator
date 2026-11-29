import { z } from "zod/v4";
import { ask } from "./ai-client";
import { contributions,isSimulatedContribution } from "./evidence";
import { now,type Workshop } from "./workshop-store";
import { organizationFingerprint,type OrgSummary,type Organization } from "./organization-store";
import { logger } from "./logger";

export async function summarizeOrganization(org:Organization,workshops:Workshop[],provider:typeof ask=ask):Promise<OrgSummary>{
  // Include each workshop, with explicitly disclosed representative excerpts.
  const sources=workshops.flatMap(w=>w.rooms.flatMap(r=>{
    const selected=r.submissions.length>1?[r.submissions[0],r.submissions.at(-1)!]:r.submissions;
    return selected.map(s=>({key:`${w.code}:${s.id}`,w,r,s}));
  }));
  const ids=sources.map(s=>s.key);
  const refs=(keys:string[])=>[...new Set(keys)].map(key=>{
    const source=sources.find(s=>s.key===key);
    if(!source)throw new Error("Unknown organization source");
    return {workshopCode:source.w.code,workshopTitle:source.w.title,roomId:source.r.id,submissionId:source.s.id,quote:source.s.content.slice(0,280)};
  });
  const fingerprint=organizationFingerprint(workshops),generatedAt=now();
  const limits=[
    ...(org.coverage?[`${org.coverage.partial?"PARTIAL COVERAGE":"Coverage"}: ${org.coverage.includedRooms} included rooms; ${org.coverage.excludedRooms} excluded rooms; ${org.coverage.includedSessions} included sessions; ${org.coverage.excludedSessions} wholly excluded sessions. Findings apply only to readable sources, not the entire organization. Missing sources cannot establish absence or consensus.`]:[]),
    "Private organizational record. Access requires an eligible account and source-room authorization; share exported copies only with permission.",
    "Based on representative first/latest room contributions from every listed workshop, not an exhaustive review of every transcript.",
    "Participant claims, imported meeting notes and AI suggestions are not independently verified facts or agreed decisions.",
    ...(workshops.length===1?["Only one workshop is available; recurring cross-workshop themes and evolution cannot yet be established."]:[]),
    ...(workshops.some(w=>contributions(w).some(isSimulatedContribution))?["Some source material is explicitly simulated, not real participant testimony."]:[]),
  ];
  const base={fingerprint,generatedAt,workshopCodes:workshops.map(w=>w.code),stale:false,coverage:org.coverage};
  const item=z.object({title:z.string().min(1),body:z.string().min(1),sourceKeys:z.array(z.enum(ids as [string,...string[]])).min(1).max(5)});
  const schema=z.object({title:z.string().min(1),overview:z.string().min(1),
    recurringThemes:z.array(item).max(5),openGaps:z.array(item).max(5),decisionsIdeas:z.array(item).max(6),evolution:z.array(item).max(5),
    limitations:z.array(z.string()).max(5)});
  try{
    const {$schema:_v,...json}=z.toJSONSchema(schema),maxExcerpt=Math.max(80,Math.min(2000,Math.floor(60000/Math.max(1,sources.length))));
    const result=await provider(`Synthesize only the readable subset of this organization's workshop knowledge. Coverage metadata states included/excluded rooms and sessions. Excluded records were NOT examined: never infer organizational consensus, verified absences, or gaps across those records. Only included workshops are represented in the metadata; only first/latest contributions per readable room are shown, potentially abbreviated. Never claim an exhaustive review or a verified absence.
Return recurringThemes (only patterns supported by at least TWO workshop codes), openGaps (candidate unresolved questions; explain why they matter), decisionsIdeas (separate proposed ideas from explicitly recorded agreement), and evolution (cite dated earlier/later sources, describe actual change or continuity, not causation or invented organizational progress).
Use actual sourceKeys for each finding. Quotes are supplied by the server. No invented attendees, owners or external research. A single workshop cannot demonstrate cross-session recurrence/evolution: return empty recurringThemes/evolution for one workshop. Include incomplete coverage, simulation, voice transcription and professional-advice limitations as applicable.`,{
      organization:{name:org.name,description:org.description},
      coverage:org.coverage,
      workshops:workshops.map(w=>({code:w.code,title:w.title,topic:w.topic.slice(0,300),createdAt:w.createdAt,status:w.status,tags:w.tags,
        stages:w.stages,currentStage:w.currentStage,contributionCount:contributions(w).length})),
      sources:sources.map(x=>({sourceKey:x.key,workshopCode:x.w.code,room:x.r.name,stage:x.s.stage,date:x.s.createdAt,source:x.s.source||"typed",
        sourceLabel:x.s.sourceLabel,content:x.s.content.slice(0,maxExcerpt)})),
    },json);
    if(result){
      const p=schema.parse(result);
      const map=(i:z.infer<typeof item>)=>({title:i.title,body:i.body,evidence:refs(i.sourceKeys)});
      return {...base,title:p.title,overview:p.overview,source:"ai",
        recurringThemes:p.recurringThemes.filter(i=>new Set(refs(i.sourceKeys).map(e=>e.workshopCode)).size>=2).map(map),
        openGaps:p.openGaps.map(map),decisionsIdeas:p.decisionsIdeas.map(map),
        evolution:workshops.length>1?p.evolution.filter(i=>new Set(refs(i.sourceKeys).map(e=>e.workshopCode)).size>=2).map(map):[],
        limitations:[...new Set([...p.limitations,...limits])]};
    }
  }catch{logger.warn("Organization AI summary unavailable; using labeled source chronology");}
  return {...base,title:`${org.name} — workshop knowledge`,source:"deterministic",
    overview:`Source-excerpt index of ${workshops.length} workshops. AI synthesis was unavailable; no recurring themes, decisions or blind spots have been inferred.`,
    recurringThemes:[],openGaps:[],decisionsIdeas:workshops.map(w=>({
      title:w.title,body:`Recorded ${w.createdAt.slice(0,10)}. ${contributions(w).length} contributions; review source excerpts before drawing conclusions.`,
      evidence:refs(sources.filter(s=>s.w.code===w.code).slice(-2).map(s=>s.key)),
    })),evolution:[],limitations:["Deterministic chronology, not expert or AI thematic analysis.",...limits]};
}
