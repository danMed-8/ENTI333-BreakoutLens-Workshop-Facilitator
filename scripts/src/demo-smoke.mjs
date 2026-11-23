import assert from "node:assert/strict";

const base=process.env.TEST_BASE_URL||"http://localhost:80/api";
async function request(path,method="GET",data,status=200){
  const response=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},...(data?{body:JSON.stringify(data)}:{})});
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body)); return body;
}
const demo=await request("/workshops/demo","POST",undefined,201);
const path=`/workshops/${demo.code}`;
assert.equal(demo.demo.participants.length,6);
assert.equal(demo.rooms.length,3);
assert.equal(demo.rooms.flatMap(r=>r.submissions).length,0);
let w=await request(path+"/demo-round","POST");
assert.equal(w.rooms.flatMap(r=>r.submissions).length,6);
assert.ok(w.rooms.every(r=>r.submissions.length===2));
assert.equal(w.currentStage,0);
assert.equal(w.curveballs.length,0);
assert.equal(w.demo.rounds.length,1);
console.log("Stage 1: six live contributions, no automatic stage change or curveball");

w=await request(path,"PATCH",{advanceStage:true});
assert.equal(w.rooms.flatMap(r=>r.submissions).length,6,"Stage advancement must not run AI participants");
const suggested=await request(path+"/curveball-suggestion","POST");
assert.ok(suggested.curveballSuggestion.content);
const curveball=suggested.curveballSuggestion.content;
await request(path,"PATCH",{curveball});
w=await request(path+"/demo-round","POST");
assert.equal(w.demo.rounds.at(-1).stage,1);
assert.equal(w.demo.rounds.at(-1).curveballCount,1);
assert.ok(w.rooms.every(r=>r.submissions.filter(s=>s.stage===1).length===2));
assert.ok(w.rooms.flatMap(r=>r.submissions).filter(s=>s.stage===1).every(s=>s.content.includes("Changed proposal:")&&s.content.includes("Validation test:")));
const stage2=await request(path+"/synthesis","POST");
assert.equal(stage2.submissionCount,12);
console.log("Stage 2: revised proposals after the pushed AI curveball; cumulative report includes 12 ideas");

await request(path,"PATCH",{advanceStage:true});
w=await request(path+"/demo-round","POST");
assert.equal(w.currentStage,2);
assert.equal(w.demo.rounds.at(-1).stage,2);
assert.equal(w.demo.rounds.at(-1).curveballCount,1);
const submissions=w.rooms.flatMap(r=>r.submissions);
assert.equal(submissions.length,18);
assert.equal(new Set(submissions.map(s=>s.participantId)).size,6);
assert.ok(submissions.every(s=>s.source==="ai-demo"&&s.demoRound>0));
assert.ok(submissions.filter(s=>s.stage===2).every(s=>s.content.includes("Proposed owner:")&&s.content.includes("Success measure:")&&s.content.includes("Mitigation:")));
assert.ok(w.rooms.every(r=>[0,1,2].every(stage=>r.submissions.filter(s=>s.stage===stage).length===2)));
const final=await request(path+"/synthesis","POST");
assert.equal(final.submissionCount,18);
assert.ok(final.debriefPrompts.length>=3);
const persisted=await request(path);
assert.equal(persisted.demo.rounds.length,3);
assert.equal(persisted.synthesis.submissionCount,18);
await request(path,"PATCH",{advanceStage:true},409);
console.log(JSON.stringify({
  status:"passed",code:demo.code,source:final.source,curveball,
  stage2Example:submissions.find(s=>s.stage===1).content,
  stage3Example:submissions.find(s=>s.stage===2).content,
  checks:"Three on-demand AI rounds, six distinct personas, stage 2 revisions, curveball reaction, stage 3 next steps, cumulative reports at stages 2 and 3, persisted history, final-stage bound",
},null,2));
