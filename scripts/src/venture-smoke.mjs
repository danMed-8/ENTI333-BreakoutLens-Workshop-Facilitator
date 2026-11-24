import assert from "node:assert/strict";
const base=process.env.TEST_BASE_URL||"http://localhost:80/api";
async function request(path,method="GET",data,status=200){
  const response=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},...(data?{body:JSON.stringify(data)}:{})});
  const body=await response.json();assert.equal(response.status,status,JSON.stringify(body));return body;
}
const all=w=>w.rooms.flatMap(r=>r.submissions.map(s=>({...s,roomId:r.id})));
const checkSources=(w,refs)=>{
  assert.ok(refs.length);
  for(const e of refs){const s=all(w).find(s=>s.id===e.submissionId);assert.ok(s);assert.equal(e.roomId,s.roomId);assert.ok(s.content.includes(e.quote));}
};
const demo=await request("/workshops/demo","POST",undefined,201);
const path=`/workshops/${demo.code}`;
console.log("Live venture verification:",demo.code);
assert.equal(demo.playbook,"venture-validation");assert.ok(demo.context);assert.ok(demo.successCriteria);
await request(path+"/lens","POST",undefined,400);
let w=await request(path+"/demo-round","POST");
assert.equal(w.currentStage,0);assert.equal(all(w).length,6);
w=await request(path+"/lens","POST");
assert.equal(w.lensScan.source,"ai","Verify live AI, not fallback, during this connected rehearsal");
assert.ok(w.lensScan.findings.length);assert.equal(w.interventions.length,0,"Scanning must not send messages");
for(const finding of w.lensScan.findings)checkSources(w,finding.evidence);
const cached=await request(path+"/lens","POST");
assert.equal(cached.lensScan.id,w.lensScan.id,"Unchanged rooms must reuse scan without another AI call");
const finding=w.lensScan.findings[0];
w=await request(path+"/interventions","POST",{findingId:finding.id,question:finding.question,roomIds:["1"]},201);
const iv=w.interventions.at(-1),qpath=path+`/interventions/${iv.id}`;
assert.deepEqual(iv.roomIds,["1"]);assert.equal(iv.status,"open");
checkSources(w,iv.evidence);
await request(qpath,"PATCH",{status:"addressed",note:"Must not mark addressed before any reply"},400);
await request(path+"/rooms/2/submissions","POST",{content:"A wrong-room response must be rejected",interventionId:iv.id},400);
await request(path+"/interventions","POST",{findingId:finding.id,question:"Do not send a stale finding",roomIds:["2"]},409);
w=await request(path,"PATCH",{advanceStage:true});
assert.equal(all(w).length,6,"Stage change must not generate automatic replies");
w=await request(path+"/demo-round","POST");
assert.equal(all(w).length,12);
const replies=all(w).filter(s=>s.interventionId===iv.id);
assert.equal(replies.length,2);assert.ok(replies.every(s=>s.roomId==="1"),"Targeted question must not link unrelated rooms");
assert.equal(w.interventions[0].status,"open","Replies must not silently mark a gap resolved");
w=await request(qpath,"PATCH",{status:"addressed",note:"Facilitator review: the team now proposes testing demand before building."});
assert.equal(w.interventions[0].reviewedSubmissionIds.length,2);
const stage2=await request(path+"/synthesis","POST");
assert.equal(stage2.source,"ai");assert.equal(stage2.submissionCount,12);assert.ok(stage2.validationBrief.experiments.length);
assert.ok(stage2.validationBrief.limitations.some(s=>/simulat/i.test(s)));
console.log("Verified targeted delivery, linked replies, explicit human assessment, cached scan and stage-two brief");
await request(path,"PATCH",{advanceStage:true});
w=await request(path+"/demo-round","POST");
assert.equal(all(w).length,18);
const report=await request(path+"/synthesis","POST");
assert.equal(report.source,"ai");assert.equal(report.submissionCount,18);
for(const exp of report.validationBrief.experiments){checkSources(w,exp.evidence);assert.ok(exp.owner&&exp.timeframe&&exp.successMetric);}
for(const shift of report.validationBrief.shifts){
  const room=w.rooms.find(r=>r.id===shift.roomId);
  assert.ok(room.submissions.find(s=>s.id===shift.beforeSubmissionId));
  assert.ok(room.submissions.find(s=>s.id===shift.afterSubmissionId));
}
const persisted=await request(path);
assert.equal(persisted.synthesis.submissionCount,18);
assert.equal(persisted.interventions[0].status,"addressed");
assert.ok(persisted.lensScan.fingerprint);
const sample=await request("/workshops/venture-sample","POST",undefined,201);
assert.equal(all(sample).length,6);assert.ok(all(sample).every(s=>/simulat/.test(s.source)));
console.log(JSON.stringify({status:"passed",code:demo.code,sample:sample.code,source:report.source,
  contributions:18,experiments:report.validationBrief.experiments.length,proposalShifts:report.validationBrief.shifts.length,
  checks:"Three stages, AI room scan, cached freshness, exact source quotes, facilitator-approved targeted delivery, wrong-room rejection, linked replies, human assessment, cumulative validation briefs, persistence, sample disclosure"},null,2));
