import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { ImportRoomNotesBody,ImportRoomNotesParams,UpdateRoomCoachBody,UpdateRoomCoachParams,
  DismissCoachNudgeBody,DismissCoachNudgeParams,GetWorkshopResponse } from "@workspace/api-zod";
import { mutateWorkshop,findRoom,now,HttpError,markReportStale } from "../lib/workshop-store";
import { splitMeetingNotes } from "../lib/meeting-import";

const router:IRouter=Router();
router.post("/workshops/:code/rooms/:roomId/imports",async(req,res):Promise<void>=>{
  const {code,roomId}=ImportRoomNotesParams.parse(req.params),input=ImportRoomNotesBody.parse(req.body);
  if(!input.content.trim())throw new HttpError(400,"Paste some meeting notes before importing.");
  const sourceLabel=input.sourceLabel?.trim()||"External meeting notes";
  const w=await mutateWorkshop(code,w=>{
    const room=findRoom(w,roomId);
    const existing=room.submissions.filter(s=>s.importId===input.importId).sort((a,b)=>(a.importPart||0)-(b.importPart||0));
    if(existing.length){
      if(existing.map(s=>s.content).join("")!==input.content||existing[0].sourceLabel!==sourceLabel)throw new HttpError(409,"This import identifier already belongs to different notes. Start a new import.");
      return;
    }
    if(input.interventionId&&!w.interventions?.some(i=>i.id===input.interventionId&&i.roomIds.includes(roomId)))throw new HttpError(400,"That question was not sent to this room.");
    const parts=splitMeetingNotes(input.content),createdAt=now();
    room.submissions.push(...parts.map((content,i)=>({
      id:randomUUID(),content,contributor:sourceLabel,participantId:`import-${input.importId}`,
      stage:w.currentStage,createdAt,source:"external",sourceLabel,importId:input.importId,importPart:i+1,importParts:parts.length,
      ...(input.interventionId?{interventionId:input.interventionId}:{}),
    })));
    markReportStale(w);
  });
  res.status(201).json(GetWorkshopResponse.parse(w));
});
router.patch("/workshops/:code/rooms/:roomId/coach",async(req,res):Promise<void>=>{
  const {code,roomId}=UpdateRoomCoachParams.parse(req.params),{enabled}=UpdateRoomCoachBody.parse(req.body);
  const w=await mutateWorkshop(code,w=>{
    const room=findRoom(w,roomId);
    room.coach??={enabled:false,status:"idle"};
    room.coach.enabled=enabled;
    if(!enabled){
      delete room.coach.pendingFingerprint;delete room.coach.dueAt;delete room.coach.jobId;
      room.coach.status=room.coach.nudge?(room.coach.nudge.dismissedAt?"dismissed":"raised"):"idle";
    }
  });
  res.json(GetWorkshopResponse.parse(w));
});
router.post("/workshops/:code/rooms/:roomId/coach/dismiss",async(req,res):Promise<void>=>{
  const {code,roomId}=DismissCoachNudgeParams.parse(req.params),{nudgeId}=DismissCoachNudgeBody.parse(req.body);
  const w=await mutateWorkshop(code,w=>{
    const c=findRoom(w,roomId).coach;
    if(!c?.nudge||c.nudge.id!==nudgeId)throw new HttpError(409,"The coach nudge changed. Refresh before dismissing it.");
    c.nudge.dismissedAt=now();
    if(c.status==="raised")c.status="dismissed";
  });
  res.json(GetWorkshopResponse.parse(w));
});
export default router;
