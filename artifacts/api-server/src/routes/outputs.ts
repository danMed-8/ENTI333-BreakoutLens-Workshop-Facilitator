import { Router,type IRouter } from "express";
import { GenerateWorkshopOutputParams,GenerateWorkshopOutputBody,GenerateWorkshopOutputResponse } from "@workspace/api-zod";
import { getWorkshop,mutateWorkshop,HttpError } from "../lib/workshop-store";
import { generateOutput } from "../lib/workshop-output";
import { analysisFingerprint } from "../lib/evidence";
import { withBusy } from "../lib/analysis-lock";

const router:IRouter=Router();
router.post("/workshops/:code/outputs",async(req,res):Promise<void>=>{
  const {code}=GenerateWorkshopOutputParams.parse(req.params),{format}=GenerateWorkshopOutputBody.parse(req.body);
  const output=await withBusy(`output:${code.toUpperCase()}:${format}`,async()=>{
    const snapshot=await getWorkshop(code);
    if(!snapshot.rooms.some(r=>r.submissions.length))throw new HttpError(400,"Add room contributions before generating an output.");
    const result=await generateOutput(snapshot,format);
    await mutateWorkshop(code,w=>{
      result.stale=analysisFingerprint(w)!==result.fingerprint;
      w.outputs=[...(w.outputs||[]).filter(o=>o.format!==format),result];
      if(format==="adaptive"&&result.analysis){
        result.analysis.stale=result.stale;w.synthesis=result.analysis;
      }
    });
    return result;
  });
  res.json(GenerateWorkshopOutputResponse.parse(output));
});
export default router;
