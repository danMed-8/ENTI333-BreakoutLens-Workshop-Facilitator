import { createHash } from "node:crypto";
import type { Workshop, Room } from "./workshop-store";

export const COACH_DEBOUNCE_MS=15000;
export const COACH_COOLDOWN_MS=120000;
export function roomCoachFingerprint(w:Workshop,r:Room){
  return createHash("sha256").update(JSON.stringify({
    topic:w.topic,persona:w.persona,context:w.context,goal:w.successCriteria,stage:w.currentStage,
    submissions:r.submissions,curveballs:w.curveballs,
    questions:w.interventions?.filter(i=>i.roomIds.includes(r.id)),
  })).digest("hex");
}
export function scheduleCoachChecks(w:Workshop,time=Date.now()){
  for(const room of w.rooms){
    const c=room.coach;
    if(!c?.enabled)continue;
    const fingerprint=roomCoachFingerprint(w,room);
    if(c.lastFingerprint===fingerprint||c.pendingFingerprint===fingerprint)continue;
    if(!room.submissions.some(s=>s.stage===w.currentStage))continue;
    c.pendingFingerprint=fingerprint;c.status="pending";
    const last=Date.parse(c.lastStartedAt||"")||0;
    // Do not postpone forever while continuous transcript batches arrive.
    const scheduled=Date.parse(c.dueAt||"")||time+COACH_DEBOUNCE_MS;
    c.dueAt=new Date(Math.max(Math.min(scheduled,time+COACH_DEBOUNCE_MS),last+COACH_COOLDOWN_MS)).toISOString();
    delete c.error;
  }
}
