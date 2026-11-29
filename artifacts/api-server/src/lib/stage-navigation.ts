import { HttpError,markReportStale,type Workshop } from "./workshop-store";

export function switchStage(w:Workshop,input:{advanceStage?:boolean;stageIndex?:number;expectedStage?:number}){
  if(input.advanceStage&&input.stageIndex!==undefined)throw new HttpError(400,"Choose a target stage or advance, not both.");
  if(!input.advanceStage&&input.stageIndex===undefined)return;
  if(input.expectedStage!==undefined&&input.expectedStage!==w.currentStage)throw new HttpError(409,"The stage changed in another tab. Refresh and try again.");
  const target=input.stageIndex??w.currentStage+1;
  if(!Number.isInteger(target)||target<0||target>=w.stages.length)throw new HttpError(400,"Choose an existing workshop stage.");
  if(target!==w.currentStage){
    w.currentStage=target;markReportStale(w);
    delete w.curveballSuggestion;
  }
}
