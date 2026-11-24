import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const base=process.env.TEST_BASE_URL||"http://localhost:80/api";
async function request(path,method="GET",data,status=200){
  const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},...(data?{body:JSON.stringify(data)}:{})});
  const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));return body;
}
const w=await request("/workshops","POST",{
  title:"Test — choosing a community garden location",topic:"Which location should our neighbourhood use for a community garden: the library courtyard or the school field?",
  persona:"A thoughtful community planning coach. Weigh accessibility, soil and water, resident input and maintenance; do not assume a startup context.",
  stages:["Explore options","Compare trade-offs","Choose next steps"],roomCount:2,playbook:"open-workshop",reportFormat:"decision",
  successCriteria:"Clarify options and trade-offs. Do not invent a final decision or assign real volunteers.",
},201);
const path=`/workshops/${w.code}`,room=path+"/rooms/1";
console.log("Voice verification session:",w.code);
const captureId=randomUUID(),other=randomUUID();
await request(room+"/listening","PATCH",{captureId,action:"start"});
await request(room+"/listening","PATCH",{captureId:other,action:"start"},409);
const wav=await readFile(process.argv[2]||"generated-artifacts/voice-fixture.wav");
const input={captureId,sequence:0,stage:0,audioBase64:wav.toString("base64")};
const invalid={...input,audioBase64:Buffer.alloc(100).toString("base64")};
await request(room+"/audio","POST",invalid,400);
const result=await request(room+"/audio","POST",input);
assert.ok(result.transcript.length>10,"A real speech fixture must return speech, not a canned sentence");
assert.equal(result.duplicate,false);
const submission=result.workshop.rooms[0].submissions.find(s=>s.id===result.submissionId);
assert.equal(submission.source,"voice");assert.equal(submission.contributor,"Room microphone");assert.equal(submission.stage,0);
const duplicate=await request(room+"/audio","POST",input);
assert.equal(duplicate.duplicate,true);assert.equal(duplicate.submissionId,result.submissionId);
await request(room+"/listening","PATCH",{captureId,action:"pause"});
await request(room+"/listening","PATCH",{captureId,action:"heartbeat"});
const paused=await request(path);
assert.equal(paused.rooms[0].listening.status,"paused","Delayed heartbeat must not resume the mic");
await request(room+"/listening","PATCH",{captureId,action:"start"});
await request(path,"PATCH",{advanceStage:true});
const late=await request(room+"/audio","POST",{...input,sequence:1});
assert.equal(late.workshop.rooms[0].submissions.at(-1).stage,0,"Delayed upload must retain captured stage");
await request(room+"/listening","PATCH",{captureId,action:"stop"});
await request(room+"/submissions","POST",{content:"The library courtyard has water nearby and step-free access, but residents have not agreed on maintenance responsibilities."},201);
await request(path+"/rooms/2/submissions","POST",{content:"The school field has more space, but we need permission and a soil safety assessment. We prefer assessing both sites before choosing."},201);
const report=await request(path+"/synthesis","POST");
assert.equal(report.source,"ai");assert.equal(report.report.format,"decision");
assert.ok(report.report.sections.length>=2);
assert.ok(!report.validationBrief,"A community-planning decision should not be forced into a venture brief");
await request(room+"/submissions","POST",{content:"We should invite nearby residents before making any location decision."},201);
const saved=await request(path);
assert.equal(saved.synthesis.report.title,report.report.title,"New contributions must not erase a report");
assert.equal(saved.synthesis.stale,true);
assert.ok(saved.rooms[0].submissions.some(s=>s.id===result.submissionId));
console.log(JSON.stringify({status:"passed",code:w.code,transcript:result.transcript,reportTitle:report.report.title,
  checks:"Speech provider, persistent transcript, retry deduplication, single microphone lease, explicit pause/resume/stop, capture-stage preservation, any-topic decision report, preserved stale report"},null,2));
