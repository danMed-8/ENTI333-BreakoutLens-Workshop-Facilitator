import { createHash } from "node:crypto";
import type { Workshop } from "./workshop-store";

export const contributions=(w:Workshop)=>w.rooms.flatMap(room=>room.submissions.map(s=>({...s,roomId:room.id,roomName:room.name})));
export const isSimulatedContribution=(s:{source?:string;demoRound?:number})=>s.demoRound!==undefined||/demo|sample|simul|synthetic/i.test(s.source||"");
export function evidenceRefs(w:Workshop,ids:string[]){
  const sources=contributions(w);
  return [...new Set(ids)].map(id=>{
    const source=sources.find(s=>s.id===id);
    if(!source) throw new Error("Unknown contribution reference");
    return {submissionId:id,roomId:source.roomId,quote:source.content.slice(0,280)};
  });
}
export function analysisFingerprint(w:Workshop){
  // Exclude the analysis itself and timestamps so concurrent scans share cached results.
  return createHash("sha256").update(JSON.stringify({
    topic:w.topic,persona:w.persona,playbook:w.playbook,context:w.context,successCriteria:w.successCriteria,
    stage:w.currentStage,reportFormat:w.reportFormat,submissions:contributions(w),curveballs:w.curveballs,interventions:w.interventions||[],
  })).digest("hex");
}
export function validShift(w:Workshop,shift:{roomId:string;beforeSubmissionId:string;afterSubmissionId:string;interventionId?:string}){
  const room=w.rooms.find(r=>r.id===shift.roomId);
  const before=room?.submissions.find(s=>s.id===shift.beforeSubmissionId);
  const after=room?.submissions.find(s=>s.id===shift.afterSubmissionId);
  if(!before||!after||before.id===after.id) return false;
  if(room!.submissions.indexOf(after)<=room!.submissions.indexOf(before)) return false;
  if(shift.interventionId && (!w.interventions?.some(i=>i.id===shift.interventionId&&i.roomIds.includes(room!.id)) || after.interventionId!==shift.interventionId)) return false;
  return true;
}
