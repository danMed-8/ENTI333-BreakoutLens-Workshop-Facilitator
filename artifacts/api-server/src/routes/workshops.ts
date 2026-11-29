import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateWorkshopBody, GetWorkshopParams, UpdateWorkshopBody, SubmitIdeaBody,
  SubmitIdeaParams, FacilitateRoomParams, GenerateSynthesisParams,
  GetWorkshopResponse, ListWorkshopsResponse, GenerateSynthesisResponse,
  SuggestCurveballParams,
  RunDemoRoundParams,
  DeleteWorkshopParams,DeleteWorkshopBody,
} from "@workspace/api-zod";
import { listWorkshops, getWorkshop, saveNewWorkshop, mutateWorkshop, findRoom, HttpError, now, markReportStale,deleteWorkshop } from "../lib/workshop-store";
import { switchStage } from "../lib/stage-navigation";
import { createSample } from "../lib/sample";
import { generateNote, suggestCurveball } from "../lib/ai";
import { createDemoWorkshop, generateDemoRound, applyDemoRound, demoContext } from "../lib/demo";
import { generateWorkshopSynthesis } from "../lib/workshop-report";
import { withBusy } from "../lib/analysis-lock";
import { userActor } from "../lib/access-context";
import intelligenceRouter from "./intelligence";
import { analysisFingerprint } from "../lib/evidence";

const router:IRouter=Router();
router.use(intelligenceRouter);
router.get("/workshops",async (_req,res):Promise<void>=>{
  res.json(ListWorkshopsResponse.parse(await listWorkshops()));
});
router.post("/workshops",async(req,res):Promise<void>=>{
  const input=CreateWorkshopBody.parse(req.body);
  if(!input.title.trim()||!input.topic.trim()||!input.persona.trim()||input.stages.some(s=>!s.trim())) throw new HttpError(400,"Please fill in the title, topic, persona, and all stages.");
  res.status(201).json(GetWorkshopResponse.parse(await saveNewWorkshop(input)));
});
router.post("/workshops/sample",async(_req,res):Promise<void>=>{
  res.status(201).json(GetWorkshopResponse.parse(await createSample()));
});
router.post("/workshops/demo",async(_req,res):Promise<void>=>{
  res.status(201).json(GetWorkshopResponse.parse(await createDemoWorkshop()));
});
router.post("/workshops/:code/demo-round",async(req,res):Promise<void>=>{
  const {code}=RunDemoRoundParams.parse(req.params);
  const result=await withBusy(`demo:${code.toUpperCase()}`,async()=>{
    const snapshot=await getWorkshop(code);
    const context=demoContext(snapshot);
    const responses=await generateDemoRound(snapshot);
    return mutateWorkshop(code,w=>{
      if(demoContext(w)!==context) throw new HttpError(409,"The stage, curveballs, or room discussion changed while participants were responding. Nothing was added; ask them to respond again.");
      applyDemoRound(w,responses);
    });
  });
  res.json(GetWorkshopResponse.parse(result));
});
router.get("/workshops/:code",async(req,res):Promise<void>=>{
  const {code}=GetWorkshopParams.parse(req.params);
  res.json(GetWorkshopResponse.parse(await getWorkshop(code)));
});
router.delete("/workshops/:code",async(req,res):Promise<void>=>{
  const {code}=DeleteWorkshopParams.parse(req.params),{confirmCode}=DeleteWorkshopBody.parse(req.body);
  await deleteWorkshop(code,confirmCode);
  res.status(204).end();
});
router.patch("/workshops/:code",async(req,res):Promise<void>=>{
  const {code}=GetWorkshopParams.parse(req.params);
  const input=UpdateWorkshopBody.parse(req.body);
  if(input.advanceStage&&input.stageIndex!==undefined)throw new HttpError(400,"Choose either a target stage or advance, not both.");
  if(!input.advanceStage&&input.stageIndex===undefined&&!input.curveball?.trim()&&input.organizationId===undefined&&input.tags===undefined&&input.status===undefined) throw new HttpError(400,"Choose a stage change, curveball or session metadata to update.");
  const w=await mutateWorkshop(code,w=>{
    if(input.organizationId!==undefined)w.organizationId=input.organizationId;
    if(input.tags!==undefined)w.tags=[...new Set(input.tags.map(t=>t.trim()).filter(Boolean))];
    if(input.status!==undefined)w.status=input.status;
    switchStage(w,input);
    if(input.curveball?.trim()){w.curveballs.push({content:input.curveball.trim(),createdAt:now()});markReportStale(w);delete w.curveballSuggestion;}
  });
  res.json(GetWorkshopResponse.parse(w));
});
router.post("/workshops/:code/rooms/:roomId/submissions",async(req,res):Promise<void>=>{
  const {code,roomId}=SubmitIdeaParams.parse(req.params);
  const input=SubmitIdeaBody.parse(req.body);
  if(!input.content.trim()) throw new HttpError(400,"Enter an idea before submitting.");
  const w=await mutateWorkshop(code,w=>{
    const room=findRoom(w,roomId);
    if(input.interventionId && !w.interventions?.some(i=>i.id===input.interventionId&&i.roomIds.includes(roomId)))
      throw new HttpError(400,"That question was not sent to this room.");
    const a=userActor();
    room.submissions.push({id:randomUUID(),content:input.content.trim(),contributor:a.name||"Team member",participantId:a.userId,stage:w.currentStage,createdAt:now(),
      ...(input.interventionId?{interventionId:input.interventionId}:{})});
    markReportStale(w);
  });
  res.status(201).json(GetWorkshopResponse.parse(w));
});
router.post("/workshops/:code/rooms/:roomId/facilitate",async(req,res):Promise<void>=>{
  const {code,roomId}=FacilitateRoomParams.parse(req.params);
  const result=await withBusy(`room:${code.toUpperCase()}:${roomId}`,async()=>{
    const snapshot=await getWorkshop(code),room=findRoom(snapshot,roomId);
    if(!room.submissions.some(s=>s.stage===snapshot.currentStage)) throw new HttpError(400,"Submit at least one response in the current stage before running the facilitator.");
    const note=await generateNote(snapshot,room);
    return mutateWorkshop(code,w=>{
      if(w.currentStage!==snapshot.currentStage) throw new HttpError(409,"The stage changed during analysis. Run the facilitator again for the new stage.");
      findRoom(w,roomId).notes.push(note);
      markReportStale(w);
    });
  });
  res.json(GetWorkshopResponse.parse(result));
});
router.post("/workshops/:code/curveball-suggestion",async(req,res):Promise<void>=>{
  const {code}=SuggestCurveballParams.parse(req.params);
  const result=await withBusy(`curveball:${code.toUpperCase()}`,async()=>{
    const snapshot=await getWorkshop(code);
    if(!snapshot.rooms.some(r=>r.submissions.length)) throw new HttpError(400,"Collect room ideas first so the AI can identify a relevant gap or assumption.");
    const suggestion=await suggestCurveball(snapshot);
    return mutateWorkshop(code,w=>{
      if(analysisFingerprint(w)!==analysisFingerprint(snapshot)) throw new HttpError(409,"Room activity changed during analysis. Generate again to use the latest discussion.");
      w.curveballSuggestion=suggestion;
    });
  });
  res.json(GetWorkshopResponse.parse(result));
});
router.post("/workshops/:code/synthesis",async(req,res):Promise<void>=>{
  const {code}=GenerateSynthesisParams.parse(req.params);
  const report=await withBusy(`synthesis:${code.toUpperCase()}`,async()=>{
    const snapshot=await getWorkshop(code);
    if(!snapshot.rooms.some(r=>r.submissions.length)) throw new HttpError(400,"Collect at least one room submission before generating a report.");
    const report=await generateWorkshopSynthesis(snapshot);
    await mutateWorkshop(code,w=>{
      // Retain a clearly marked snapshot instead of losing a useful report just
      // because a new transcript batch arrived while it was being generated.
      report.stale=analysisFingerprint(w)!==analysisFingerprint(snapshot);
      w.synthesis=report;
      w.outputs=[...(w.outputs||[]).filter(o=>o.format!=="adaptive"),{
        id:randomUUID(),format:"adaptive",source:report.source,fingerprint:analysisFingerprint(snapshot),
        generatedAt:report.generatedAt,submissionCount:report.submissionCount,stale:report.stale,analysis:report,
      }];
    });
    return report;
  });
  res.json(GenerateSynthesisResponse.parse(report));
});
export default router;
