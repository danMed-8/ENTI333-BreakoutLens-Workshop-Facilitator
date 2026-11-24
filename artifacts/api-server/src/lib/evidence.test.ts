import assert from "node:assert/strict";
import { test } from "node:test";
import type { Workshop } from "./workshop-store";
import { analysisFingerprint, evidenceRefs, validShift, isSimulatedContribution } from "./evidence";

function fixture():Workshop {
  return {id:"w",code:"TEST",title:"test",topic:"Venture validation",persona:"Mentor",stages:["Frame","Test"],currentStage:0,curveballs:[],createdAt:"2026-01-01",updatedAt:"2026-01-01",
    rooms:[{id:"1",name:"One",notes:[],submissions:[
      {id:"a",content:"An untested proposal",contributor:"A",participantId:"p",stage:0,createdAt:"2026-01-01"},
      {id:"b",content:"A revised proposal",contributor:"A",participantId:"p",stage:1,createdAt:"2026-01-02",interventionId:"q"},
    ]},{id:"2",name:"Two",notes:[],submissions:[]}],
    interventions:[{id:"q",title:"Test",question:"Who would pay?",rationale:"Check demand",roomIds:["1"],evidence:[],createdAt:"2026-01-01",stage:0,status:"open"}]};
}
test("source quotes come from actual submissions and unknown IDs fail",()=>{
  const w=fixture();
  assert.deepEqual(evidenceRefs(w,["a","a"]),[{submissionId:"a",roomId:"1",quote:"An untested proposal"}]);
  assert.throws(()=>evidenceRefs(w,["fabricated"]));
});
test("scan persistence and timestamps do not invalidate its fingerprint",()=>{
  const w=fixture(),before=analysisFingerprint(w);
  w.updatedAt="2026-02-01";
  w.lensScan={id:"scan",generatedAt:"now",source:"ai",submissionCount:2,stage:0,fingerprint:before,findings:[]};
  assert.equal(analysisFingerprint(w),before);
  w.currentStage=1;assert.notEqual(analysisFingerprint(w),before);
});
test("new replies and facilitator assessments invalidate scans",()=>{
  const w=fixture(),before=analysisFingerprint(w);
  w.interventions![0]!.status="addressed";
  assert.notEqual(analysisFingerprint(w),before);
  const w2=fixture(),before2=analysisFingerprint(w2);
  w2.rooms[0]!.submissions[0]!.content+=" new evidence";
  assert.notEqual(analysisFingerprint(w2),before2);
});
test("proposal shifts require chronological sources in the same room",()=>{
  const w=fixture();
  assert.equal(validShift(w,{roomId:"1",beforeSubmissionId:"a",afterSubmissionId:"b",interventionId:"q"}),true);
  assert.equal(validShift(w,{roomId:"2",beforeSubmissionId:"a",afterSubmissionId:"b"}),false);
  assert.equal(validShift(w,{roomId:"1",beforeSubmissionId:"b",afterSubmissionId:"a"}),false);
  assert.equal(validShift(w,{roomId:"1",beforeSubmissionId:"a",afterSubmissionId:"a"}),false);
  assert.equal(validShift(w,{roomId:"1",beforeSubmissionId:"a",afterSubmissionId:"b",interventionId:"invented"}),false);
});
test("sample content and AI rounds remain disclosed as simulations",()=>{
  assert.equal(isSimulatedContribution({source:"sample-simulated"}),true);
  assert.equal(isSimulatedContribution({source:"ai-demo",demoRound:1}),true);
  assert.equal(isSimulatedContribution({}),false);
});
