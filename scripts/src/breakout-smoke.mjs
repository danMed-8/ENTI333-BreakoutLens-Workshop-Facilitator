import assert from "node:assert/strict";

const base = process.env.TEST_BASE_URL || "http://localhost:80/api";
async function request(path, method="GET", data, expected=200) {
  const response = await fetch(`${base}${path}`, {
    method, headers: {"Content-Type":"application/json"},
    ...(data ? {body:JSON.stringify(data)} : {}),
  });
  const body = await response.json();
  assert.equal(response.status,expected,JSON.stringify(body));
  return body;
}
const workshop = await request("/workshops","POST",{
  title:"Workshop flow verification",topic:"How can a university support affordable student ventures?",
  persona:"Startup Assumption Challenger",roomCount:2,
  stages:["1. Diverge & Ideate","2. Challenge Assumptions","3. Risks, Gaps & Next Steps"],
},201);
assert.equal(workshop.rooms.length,2);
assert.equal(workshop.code.length,6);
const path=`/workshops/${workshop.code}`;
await request(`${path}/rooms/1/facilitate`,"POST",undefined,400);
await request(`${path}/curveball-suggestion`,"POST",undefined,400);
await request(`${path}/rooms/1/submissions`,"POST",{content:"  "},400);
await request(`${path}/rooms/1/submissions`,"POST",{
  content:"Offer free shared workspace and interview students to validate demand before a pilot.",
  contributor:"Test participant",participantId:"flow-test",
},201);
await request(`${path}/rooms/2/submissions`,"POST",{
  content:"Charge a small subscription to fund maintenance and measure venture survival after six months.",
  contributor:"Second participant",participantId:"flow-test-2",
},201);
const facilitated=await request(`${path}/rooms/1/facilitate`,"POST");
const note=facilitated.rooms[0].notes.at(-1);
assert.equal(note.questions.length,2);
assert.ok(note.summary.length);
assert.ok(["ai","deterministic"].includes(note.source));
const suggested=await request(`${path}/curveball-suggestion`,"POST");
assert.ok(suggested.curveballSuggestion.content.length);
assert.ok(suggested.curveballSuggestion.rationale.length);
assert.ok(suggested.curveballSuggestion.evidence.length);
assert.equal(suggested.curveballs.length,0,"Generating a draft must not broadcast it");
assert.deepEqual((await request(path)).curveballSuggestion,suggested.curveballSuggestion);
const edited=`${suggested.curveballSuggestion.content} Name one next step.`;
const broadcast=await request(path,"PATCH",{curveball:edited});
assert.equal(broadcast.curveballs.at(-1).content,edited);
assert.equal(broadcast.curveballSuggestion,undefined);
const report=await request(`${path}/synthesis`,"POST");
assert.ok(Array.isArray(report.themes));
assert.ok(Array.isArray(report.tensions));
assert.ok(report.gaps.every(g=>g.whyItMatters.length>0));
assert.ok(report.debriefPrompts.length>=3 && report.debriefPrompts.length<=4);
assert.equal(report.submissionCount,2);
const persisted=await request(path);
assert.equal(persisted.rooms[0].submissions.length,1);
assert.equal(persisted.rooms[0].notes.length,1);
assert.deepEqual(persisted.synthesis,report);
const updated=await request(path,"PATCH",{advanceStage:true,curveball:"Your budget is cut in half."});
assert.equal(updated.currentStage,1);
assert.equal(updated.curveballs.at(-1).content,"Your budget is cut in half.");
assert.equal(updated.synthesis,undefined);
await request(path,"PATCH",{advanceStage:true});
await request(path,"PATCH",{advanceStage:true},409);
await request("/workshops","POST",{title:"Invalid",roomCount:7},400);
await request("/workshops/NOTREAL","GET",undefined,404);
const sample=await request("/workshops/sample","POST",undefined,201);
assert.equal(sample.rooms.length,3);
assert.equal(sample.rooms.flatMap(r=>r.submissions).length,12);
assert.ok(sample.rooms.every(r=>r.notes.length));
assert.ok(sample.synthesis.gaps.length);
console.log(JSON.stringify({
  status:"passed",code:workshop.code,sampleCode:sample.code,
  checks:"create, validation, join lookup, submissions, facilitation, persisted notes and report, synthesis, stage bounds, live constraint, sample",
  facilitationSource:note.source,synthesisSource:report.source,
},null,2));
