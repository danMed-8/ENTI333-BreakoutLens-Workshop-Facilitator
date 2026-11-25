import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { sql } from "drizzle-orm";
import { db, workshopsTable } from "@workspace/db";
import { ask } from "./ai-client";
import { evidenceRefs } from "./evidence";
import { roomCoachFingerprint } from "./coach-state";
import { findRoom,mutateWorkshop,readWorkshop,now,HttpError,type Workshop,type Room } from "./workshop-store";
import { logger } from "./logger";
import { runAsWorker } from "./access-context";

const active=new Set<string>();
type Nudge=NonNullable<NonNullable<Room["coach"]>["nudge"]>;
async function detectNudge(w:Workshop,room:Room,fingerprint:string):Promise<Nudge|undefined>{
  const recent=room.submissions.slice(-12);
  const schema=z.object({
    raise:z.boolean(),title:z.string().max(120),preview:z.string().max(360),
    question:z.string().max(800),rationale:z.string().max(1200),
    category:z.enum(["new-input","drift","repetition","assumption","missing-angle"]),
    evidenceIds:z.array(z.enum(recent.map(s=>s.id) as [string,...string[]])).max(4),
  });
  try{
    const {$schema:_v,...json}=z.toJSONSchema(schema);
    const result=await ask(`You are a quiet proactive discussion coach. Decide whether to RAISE A HAND, not interrupt or provide a long answer. Flag only a useful actionable nudge: topic drift, repeated points without development, unsupported assumptions, a missing angle or a valuable question prompted by new notes. It is fine to return raise=false if no timely nudge would help.
Never assert a gap has been verified absent: only a recent window of up to 12 contributions is supplied. Do not invent consensus or people. A shared microphone is not an identified person. Imported transcripts preserve unverified source labels, not verified attendees. Do not repeat the previous dismissed/raised question unless genuinely new evidence makes it materially different. Give a short title/preview and one targeted question. Cite 1-4 relevant supplied evidenceIds when raise=true; all other fields may be empty when false. Never broadcast, mark addressed, or change the stage.`,{
      topic:w.topic,goal:w.successCriteria,persona:w.persona,context:w.context,stage:w.stages[w.currentStage],
      room:room.name,submissions:recent,windowLimited:room.submissions.length>recent.length,
      previousNudge:room.coach?.nudge,curveball:w.curveballs.at(-1)?.content,
    },json);
    if(result){
      const parsed=schema.parse(result);
      if(!parsed.raise)return undefined;
      if(!parsed.title.trim()||!parsed.question.trim()||!parsed.evidenceIds.length)throw new Error("Incomplete coach nudge");
      return {id:randomUUID(),title:parsed.title,preview:parsed.preview,question:parsed.question,
        rationale:parsed.rationale,category:parsed.category,source:"ai",evidence:evidenceRefs(w,parsed.evidenceIds),createdAt:now(),fingerprint};
    }
  }catch{logger.warn("Proactive AI check unavailable; using an explicitly rule-based reflection prompt");}
  return {id:randomUUID(),title:"New notes are ready to reflect on",preview:"Rule-based prompt: review what changed before choosing the next direction.",
    question:"Which new point changes your thinking, and which assumption still needs support?",
    rationale:"New contributions were saved. This fallback has not detected or verified drift, repetition or a missing angle.",
    category:"new-input",source:"deterministic",evidence:evidenceRefs(w,recent.slice(-2).map(s=>s.id)),createdAt:now(),fingerprint};
}
async function processRoom(code:string,roomId:string){
  let jobId:string|undefined,claimedFingerprint:string|undefined;
  try{
    const snapshot=await mutateWorkshop(code,w=>{
      const c=findRoom(w,roomId).coach;
      if(!c?.enabled||!c.pendingFingerprint)throw new HttpError(409,"No pending coach check.");
      if((Date.parse(c.dueAt||"")||0)>Date.now())throw new HttpError(409,"Coach cooldown is active.");
      if(c.status==="analyzing"&&Date.now()-(Date.parse(c.lastStartedAt||"")||0)<180000)throw new HttpError(409,"Coach check is already running.");
      claimedFingerprint=c.pendingFingerprint;jobId=randomUUID();
      c.status="analyzing";c.jobId=jobId;c.lastStartedAt=now();
    });
    const room=findRoom(snapshot,roomId),fp=claimedFingerprint!;
    const nudge=await detectNudge(snapshot,room,fp);
    await mutateWorkshop(code,w=>{
      const r=findRoom(w,roomId),c=r.coach;
      if(!c?.enabled||c.jobId!==jobId||c.pendingFingerprint!==fp||roomCoachFingerprint(w,r)!==fp)return;
      c.lastFingerprint=fp;c.checkedAt=now();delete c.pendingFingerprint;delete c.dueAt;delete c.jobId;delete c.error;
      if(nudge){c.nudge=nudge;c.status="raised";}
      else c.status=c.nudge?(c.nudge.dismissedAt?"dismissed":"raised"):"idle";
    });
  }catch(error){
    if(error instanceof HttpError&&(error.status===404||error.status===409))return;
    logger.warn({code,roomId},"Proactive coach check failed; source notes remain saved");
    if(jobId)await mutateWorkshop(code,w=>{
      const c=findRoom(w,roomId).coach;
      if(!c||c.jobId!==jobId||c.pendingFingerprint!==claimedFingerprint)return;
      c.status="error";c.error="The proactive check failed. Your notes are saved. On-request coaching is still available.";
      c.lastFingerprint=claimedFingerprint;c.checkedAt=now();
      delete c.jobId;delete c.pendingFingerprint;delete c.dueAt;
    }).catch(()=>{});
  }
}
let polling=false;
async function tick(){
  if(polling||active.size>=2)return;
  polling=true;
  try{
    const rows=await db.select().from(workshopsTable).where(sql`${workshopsTable.organizerUserId} is not null and jsonb_path_exists(${workshopsTable.document},'$.rooms[*].coach ? (@.enabled == true && (@.status == "pending" || @.status == "analyzing"))')`).limit(50);
    for(const row of rows){
      const w=readWorkshop(row.document,row.organizationId);
      for(const room of w.rooms){
        if(active.size>=2)return;
        const c=room.coach,key=`${w.code}:${room.id}`;
        if(!c?.pendingFingerprint||active.has(key)||(Date.parse(c.dueAt||"")||0)>Date.now())continue;
        if(c.status==="analyzing"&&Date.now()-(Date.parse(c.lastStartedAt||"")||0)<180000)continue;
        active.add(key);
        void processRoom(w.code,room.id).finally(()=>active.delete(key));
      }
    }
  }catch{logger.warn("Proactive coach scheduler could not read pending checks");}
  finally{polling=false;}
}
export function startProactiveCoach(){
  const timer=setInterval(()=>void runAsWorker(()=>tick()),5000);
  timer.unref();
  void runAsWorker(()=>tick());
  return ()=>clearInterval(timer);
}
