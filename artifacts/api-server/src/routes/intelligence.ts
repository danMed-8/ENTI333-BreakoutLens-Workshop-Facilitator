import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { ScanWorkshopParams, SendInterventionParams, SendInterventionBody,
  ReviewInterventionParams, ReviewInterventionBody, GetWorkshopResponse } from "@workspace/api-zod";
import { getWorkshop, mutateWorkshop, HttpError, now, markReportStale } from "../lib/workshop-store";
import { analysisFingerprint, contributions } from "../lib/evidence";
import { scanRooms } from "../lib/intelligence";
import { withBusy } from "../lib/analysis-lock";
import { createVentureSample } from "../lib/venture-sample";

const router:IRouter=Router();
router.post("/workshops/venture-sample",async(_req,res):Promise<void>=>{
  res.status(201).json(GetWorkshopResponse.parse(await createVentureSample()));
});
router.post("/workshops/:code/lens",async(req,res):Promise<void>=>{
  const {code}=ScanWorkshopParams.parse(req.params);
  const result=await withBusy(`lens:${code.toUpperCase()}`,async()=>{
    const snapshot=await getWorkshop(code);
    if(!contributions(snapshot).length) throw new HttpError(400,"Collect at least one contribution before scanning the rooms.");
    const fingerprint=analysisFingerprint(snapshot);
    if(snapshot.lensScan?.fingerprint===fingerprint) return snapshot;
    const scan=await scanRooms(snapshot);
    return mutateWorkshop(code,w=>{
      if(analysisFingerprint(w)!==fingerprint) throw new HttpError(409,"Room activity changed during the scan. Scan again to use the latest contributions.");
      w.lensScan=scan;
    });
  });
  res.json(GetWorkshopResponse.parse(result));
});
router.post("/workshops/:code/interventions",async(req,res):Promise<void>=>{
  const {code}=SendInterventionParams.parse(req.params);
  const input=SendInterventionBody.parse(req.body);
  if(input.question.trim().length<5) throw new HttpError(400,"Write a question of at least five characters.");
  const result=await mutateWorkshop(code,w=>{
    const roomIds=[...new Set(input.roomIds)];
    if(roomIds.some(id=>!w.rooms.some(r=>r.id===id))) throw new HttpError(400,"Choose existing rooms.");
    const finding=input.findingId?w.lensScan?.findings.find(f=>f.id===input.findingId):undefined;
    if(input.findingId && (!finding||w.lensScan?.fingerprint!==analysisFingerprint(w)))
      throw new HttpError(409,"This finding is no longer current. Scan the rooms again before sending it.");
    if(input.findingId && w.interventions?.some(i=>i.findingId===input.findingId))
      throw new HttpError(409,"This finding has already been sent. Review its replies or scan for a new follow-up.");
    (w.interventions??=[]).push({
      id:randomUUID(),...(finding?{findingId:finding.id}:{}),
      title:finding?.title||"Facilitator question",question:input.question.trim(),
      rationale:finding?.whyItMatters||"Question written and approved by the facilitator.",
      roomIds,evidence:finding?.evidence||[],createdAt:now(),stage:w.currentStage,status:"open",
    });
    markReportStale(w);
  });
  res.status(201).json(GetWorkshopResponse.parse(result));
});
router.patch("/workshops/:code/interventions/:interventionId",async(req,res):Promise<void>=>{
  const {code,interventionId}=ReviewInterventionParams.parse(req.params);
  const input=ReviewInterventionBody.parse(req.body);
  if(input.note.trim().length<5) throw new HttpError(400,"Explain your assessment in at least five characters.");
  const result=await mutateWorkshop(code,w=>{
    const intervention=w.interventions?.find(i=>i.id===interventionId);
    if(!intervention) throw new HttpError(404,"Question not found.");
    const replies=contributions(w).filter(s=>s.interventionId===interventionId&&intervention.roomIds.includes(s.roomId));
    if(input.status==="addressed"&&!replies.length) throw new HttpError(400,"Review at least one linked participant reply before marking this addressed.");
    intervention.status=input.status;intervention.reviewNote=input.note.trim();
    intervention.reviewedAt=now();intervention.reviewedSubmissionIds=replies.map(r=>r.id);
    markReportStale(w);
  });
  res.json(GetWorkshopResponse.parse(result));
});
export default router;
