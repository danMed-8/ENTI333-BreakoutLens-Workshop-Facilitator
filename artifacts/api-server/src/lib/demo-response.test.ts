import assert from "node:assert/strict";
import { test } from "node:test";
import { demoRoundSchema } from "./demo-response";

const ids=["a","b","c","d","e","f"];
const replies=()=>ids.map(participantId=>({participantId,content:"A specific proposed pilot that can be evaluated with students."}));
test("stage one accepts blank or null fields that only apply to later stages",()=>{
  const responses=replies().map(r=>({...r,challengedAssumption:"",revision:"",validationTest:"",owner:null,successMeasure:null}));
  const parsed=demoRoundSchema(0,ids).parse({responses});
  assert.equal(parsed.responses.length,6);
  assert.ok(!("revision" in parsed.responses[0]!));
});
test("stage two requires revisions but ignores blank final-stage fields",()=>{
  const responses=replies().map(r=>({...r,challengedAssumption:"Demand is untested",revision:"Start smaller",validationTest:"Interview commuters",owner:"",timeframe:null}));
  assert.equal(demoRoundSchema(1,ids).parse({responses}).responses.length,6);
  assert.equal(demoRoundSchema(1,ids).safeParse({responses:replies()}).success,false);
});
test("stage three requires actionable next steps and ignores blank earlier-stage fields",()=>{
  const responses=replies().map(r=>({...r,nextAction:"Run a pilot",owner:"Transit manager",timeframe:"Six weeks",successMeasure:"20% fewer car trips",risk:"Low uptake",mitigation:"Check demand first",revision:"",validationTest:null}));
  assert.equal(demoRoundSchema(2,ids).parse({responses}).responses.length,6);
  assert.equal(demoRoundSchema(2,ids).safeParse({responses:replies()}).success,false);
});
test("incomplete rosters and unknown participants are rejected",()=>{
  assert.equal(demoRoundSchema(0,ids).safeParse({responses:replies().slice(1)}).success,false);
  const responses=replies();responses[0]!.participantId="unknown";
  assert.equal(demoRoundSchema(0,ids).safeParse({responses}).success,false);
});
