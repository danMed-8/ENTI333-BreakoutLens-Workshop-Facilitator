import { Router, type IRouter } from "express";
import OpenAI, { toFile } from "openai";
import { UpdateRoomListeningParams, UpdateRoomListeningBody, TranscribeRoomAudioParams,
  TranscribeRoomAudioBody, TranscribeRoomAudioResponse, GetWorkshopResponse } from "@workspace/api-zod";
import { getWorkshop, mutateWorkshop, findRoom, now, HttpError, markReportStale } from "../lib/workshop-store";
import { withBusy } from "../lib/analysis-lock";
import { decodeAudioBatch } from "../lib/audio-input";

const router:IRouter=Router();
router.patch("/workshops/:code/rooms/:roomId/listening",async(req,res):Promise<void>=>{
  const {code,roomId}=UpdateRoomListeningParams.parse(req.params);
  const input=UpdateRoomListeningBody.parse(req.body);
  const result=await mutateWorkshop(code,w=>{
    const room=findRoom(w,roomId),prior=room.listening,timestamp=now();
    const otherActive=prior && prior.captureId!==input.captureId && prior.status==="listening" &&
      Date.now()-Date.parse(prior.lastSeenAt)<45000;
    if(input.action==="start"){
      if(otherActive) throw new HttpError(409,"Another microphone is already listening in this room. Use one shared microphone, or wait for it to stop.");
      room.listening={captureId:input.captureId,status:"listening",
        startedAt:prior?.captureId===input.captureId?prior.startedAt:timestamp,lastSeenAt:timestamp};
    }else{
      if(!prior || prior.captureId!==input.captureId) throw new HttpError(409,"This microphone no longer owns the room's listening session. Stop here and check the other device.");
      // A delayed heartbeat must never silently restart a paused/stopped mic.
      prior.lastSeenAt=timestamp;
      if(input.action==="pause")prior.status="paused";
      if(input.action==="stop")prior.status="stopped";
    }
  });
  res.json(GetWorkshopResponse.parse(result));
});
router.post("/workshops/:code/rooms/:roomId/audio",async(req,res):Promise<void>=>{
  const {code,roomId}=TranscribeRoomAudioParams.parse(req.params);
  const input=TranscribeRoomAudioBody.parse(req.body);
  const result=await withBusy(`audio:${code.toUpperCase()}:${roomId}`,async()=>{
    const snapshot=await getWorkshop(code),room=findRoom(snapshot,roomId);
    const existing=room.audioReceipts?.find(r=>r.captureId===input.captureId&&r.sequence===input.sequence);
    if(existing){
      const prior=room.submissions.find(s=>s.id===existing.submissionId);
      return {workshop:snapshot,transcript:prior?.content||"",duplicate:true,...(prior?{submissionId:prior.id}:{})};
    }
    if(room.listening?.captureId!==input.captureId) throw new HttpError(409,"Start a room listening session before uploading audio.");
    if(input.stage>snapshot.currentStage || input.stage>=snapshot.stages.length) throw new HttpError(400,"The recorded stage does not exist yet.");
    if(input.interventionId&&!snapshot.interventions?.some(i=>i.id===input.interventionId&&i.roomIds.includes(roomId)))
      throw new HttpError(400,"That question was not sent to this room.");
    const {wav,silent}=decodeAudioBatch(input.audioBase64);
    let transcript="";
    if(!silent){
      const apiKey=process.env.AI_INTEGRATIONS_OPENAI_API_KEY||process.env.OPENAI_API_KEY;
      if(!apiKey) throw new HttpError(503,"Speech transcription is unavailable. Your unsaved audio remains in this tab; retry or download it.");
      try{
        const client=new OpenAI({apiKey,baseURL:process.env.AI_INTEGRATIONS_OPENAI_BASE_URL||process.env.OPENAI_BASE_URL,timeout:45000,maxRetries:1});
        const speech=await client.audio.transcriptions.create({
          file:await toFile(wav,"room-discussion.wav",{type:"audio/wav"}),
          model:"gpt-4o-mini-transcribe",response_format:"json",
        });
        transcript=speech.text.trim();
      }catch{
        req.log.warn("Room speech transcription unavailable; no fabricated transcript saved");
        throw new HttpError(503,"Transcription failed. Listening has been paused; retry the unsaved audio or download it before leaving.");
      }
    }
    const submissionId=transcript?`voice-${input.captureId}-${input.sequence}`:undefined;
    const workshop=await mutateWorkshop(code,w=>{
      const r=findRoom(w,roomId);
      if(r.audioReceipts?.some(x=>x.captureId===input.captureId&&x.sequence===input.sequence))return;
      // Keep captured stage/question metadata, even when the host advances while
      // a clip is uploading. A final queued clip may finish after mic stop.
      if(transcript)r.submissions.push({id:submissionId!,content:transcript,contributor:"Room microphone",
        participantId:`voice-${input.captureId}`,stage:input.stage,createdAt:now(),source:"voice",
        captureId:input.captureId,audioSequence:input.sequence,...(input.interventionId?{interventionId:input.interventionId}:{})});
      (r.audioReceipts??=[]).push({captureId:input.captureId,sequence:input.sequence,createdAt:now(),...(submissionId?{submissionId}:{})});
      // Receipts for silent clips also prevent duplicate AI charges on retry.
      r.audioReceipts=r.audioReceipts.slice(-1500);
      if(transcript)markReportStale(w);
    });
    return {workshop,transcript,duplicate:false,...(submissionId?{submissionId}:{})};
  });
  res.json(TranscribeRoomAudioResponse.parse(result));
});
export default router;
