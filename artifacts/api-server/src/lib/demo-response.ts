import { z } from "zod/v4";

// Ignore irrelevant stage fields, even when the model includes blanks or nulls.
// Only the active stage's fields are required and validated.
export function demoRoundSchema(stage:number,participantIds:string[]){
  const text=z.string().trim().min(1);
  const base=z.object({
    participantId:z.enum(participantIds as [string,...string[]]),
    content:z.string().trim().min(30).max(2500),
  });
  const response=stage===1?base.extend({
    challengedAssumption:text,revision:text,validationTest:text,
  }):stage>=2?base.extend({
    nextAction:text,owner:text,timeframe:text,successMeasure:text,risk:text,mitigation:text,
  }):base;
  return z.object({responses:z.array(response).length(participantIds.length)});
}
