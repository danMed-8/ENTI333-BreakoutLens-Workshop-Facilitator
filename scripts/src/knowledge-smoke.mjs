import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
const base=process.env.TEST_BASE_URL||"http://localhost:80/api",run=randomUUID().slice(0,8),prefix=`Knowledge verification ${run}`;
const workshops=[],organizations=[];
async function request(path,method="GET",data,status=200){
  const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},...(data!==undefined?{body:JSON.stringify(data)}:{})});
  const text=await r.text(),body=text?JSON.parse(text):undefined;
  assert.equal(r.status,status,`${method} ${path}: ${text.slice(0,1000)}`);return body;
}
async function create(extra={}){
  const w=await request("/workshops","POST",{title:prefix,topic:"Choose an accessible location and operating plan for a community garden.",
    persona:"A careful community planning coach; distinguish assumptions, evidence and agreed actions.",
    roomCount:2,stages:["Explore options","Challenge assumptions","Agree next steps"],...extra},201);
  workshops.push(w.code);return w;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
  const a=await request("/organizations","POST",{name:`${prefix} A`},201),b=await request("/organizations","POST",{name:`${prefix} B`},201);
  organizations.push(a.id,b.id);
  const w=await create({organizationId:a.id,tags:["garden","access"],status:"active"});
  const second=await create({organizationId:a.id,title:`${prefix} later session`,status:"completed"});
  const other=await create({organizationId:b.id,title:`${prefix} other organization`});
  const unassigned=await create({title:`${prefix} general`});
  const path=`/workshops/${w.code}`,room=path+"/rooms/1";
  assert.equal((await request(`/library?organizationId=unassigned&q=${encodeURIComponent(prefix)}`)).items.some(s=>s.code===unassigned.code),true);
  await request(`/workshops/${other.code}/rooms/1/submissions`,"POST",{content:`UNRELATED-PRIVATE-MARKER-${run}`,contributor:"Other organization"},201);
  const content="Alex: We should use the library courtyard.\n"+"Sam: Wheelchair access, water supply and maintenance require checking.\n".repeat(76)+"Alex: This is a proposal, not an agreed location.\n";
  const importId=randomUUID();
  let current=await request(room+"/imports","POST",{content,sourceLabel:"Planning call notes",importId},201);
  const imported=current.rooms[0].submissions.filter(s=>s.importId===importId);
  assert.ok(imported.length>1);assert.equal(imported.map(s=>s.content).join(""),content);
  assert.ok(imported.every(s=>s.source==="external"&&s.stage===0&&s.sourceLabel==="Planning call notes"));
  current=await request(room+"/imports","POST",{content,sourceLabel:"Planning call notes",importId},201);
  assert.equal(current.rooms[0].submissions.length,imported.length,"retry must not duplicate notes");
  await request(room+"/imports","POST",{content:content+" changed",sourceLabel:"Planning call notes",importId},409);
  await request(room+"/imports","POST",{content:"x".repeat(60001),importId:randomUUID()},400);
  await request(`/workshops/${second.code}/rooms/1/submissions`,"POST",{content:"The school field needs reliable water and accessible paths. No final decision was made.",contributor:"Pat"},201);
  await request(path+"/rooms/2/submissions","POST",{content:"A school field may be easier to maintain, but wheelchair-accessible paths need a site audit.",contributor:"Robin"},201);
  current=await request(path,"PATCH",{advanceStage:true,tags:["garden","access","review"],status:"completed"});
  assert.equal(current.currentStage,1);
  await request(room+"/submissions","POST",{content:"The group proposed a site audit before choosing; no owner or date was agreed.",contributor:"Alex"},201);
  current=await request(room+"/facilitate","POST");assert.equal(current.rooms[0].notes.at(-1).questions.length,2);
  await request(path,"PATCH",{curveball:"Hypothetically, the courtyard water connection is unavailable for the first month."});
  const formats=["standard","meeting-minutes","technical-docs","flowchart","adaptive"];
  const saved=[];
  for(const format of formats){
    const output=await request(path+"/outputs","POST",{format});saved.push(output);
    assert.equal(output.format,format);assert.equal(output.stale,false);
    if(format==="standard")assert.equal(output.analysis.debriefPrompts.length>=3,true);
    if(format==="flowchart"){assert.ok(output.flowchart.nodes.length>=2);assert.ok(output.flowchart.edges.length>=1);}
    console.log(`Verified output: ${format} (${output.source})`);
  }
  current=await request(path);
  assert.equal(current.outputs.length,formats.length);
  for(const output of saved)assert.equal(current.outputs.find(s=>s.format===output.format).id,output.id);
  const org=await request(`/organizations/${a.id}/summary`,"POST");
  assert.equal(org.summary.stale,false);
  assert.deepEqual(new Set(org.summary.workshopCodes),new Set([w.code,second.code]));
  assert.equal(JSON.stringify(org.summary).includes(`UNRELATED-PRIVATE-MARKER-${run}`),false);
  for(const field of ["recurringThemes","openGaps","decisionsIdeas","evolution"])
    for(const finding of org.summary[field])for(const e of finding.evidence)assert.ok([w.code,second.code].includes(e.workshopCode));
  assert.equal((await request(`/organizations/${a.id}`)).summary.generatedAt,org.summary.generatedAt);
  for(const content of [
    "We assume every resident can use stairs, so there is no reason to audit wheelchair access.",
    "We already know wheelchair access does not matter; asking residents would just slow us down.",
    "No one needs to check the soil or water safety. We have no evidence, but we are certain it is safe.",
  ])await request(room+"/submissions","POST",{content,contributor:"Alex"},201);
  assert.equal((await request(`/organizations/${a.id}`)).summary.stale,true);
  current=await request(path);assert.ok(current.outputs.every(o=>o.stale));
  assert.equal(current.rooms[0].coach,undefined,"proactive coaching must default off");
  await request(room+"/coach","PATCH",{enabled:true});
  let state;
  for(let i=0;i<42;i++){
    current=await request(path);state=current.rooms[0].coach;
    if(state.checkedAt||state.status==="error")break;
    await sleep(2500);
  }
  assert.ok(state.checkedAt,`Coach never completed: ${JSON.stringify(state)}`);
  assert.ok(state.nudge,`Expected useful concern for explicitly unsupported safety/access assumptions: ${JSON.stringify(state)}`);
  assert.ok(state.nudge.evidence.length);
  current=await request(room+"/coach/dismiss","POST",{nudgeId:state.nudge.id});
  assert.equal(current.rooms[0].coach.status,"dismissed");
  const checked=state.checkedAt;
  await sleep(6000);
  current=await request(path);assert.equal(current.rooms[0].coach.checkedAt,checked);
  assert.ok(current.rooms[0].coach.nudge.dismissedAt);
  await request(room+"/coach","PATCH",{enabled:false});
  await request(room+"/submissions","POST",{content:"Paused-coach verification: we will seek evidence before making safety claims.",contributor:"Alex"},201);
  current=await request(path);assert.equal(current.rooms[0].coach.enabled,false);assert.equal(current.rooms[0].coach.pendingFingerprint,undefined);
  console.log("Verified lossless import, topic-neutral coach, stage progression, saved outputs, organization isolation and proactive inspect/dismiss state.");
  // Complete pagination past BOTH prior display limits without touching user data.
  const paginationTag=`pages-${run}`;
  for(let i=0;i<51;i++)await create({title:`${prefix} page ${i}`,tags:[paginationTag],status:"draft"});
  const first=await request(`/library?tag=${paginationTag}&status=draft&pageSize=50`);
  const last=await request(`/library?tag=${paginationTag}&status=draft&pageSize=50&page=2`);
  assert.equal(first.total,51);assert.equal(first.items.length,50);assert.equal(last.items.length,1);
  assert.equal(new Set([...first.items,...last.items].map(w=>w.code)).size,51);
  await request(path,"DELETE",{confirmCode:"WRONG"},400);assert.equal((await request(path)).code,w.code);
  await request(path,"DELETE",{confirmCode:w.code},204);
  await request(path,"GET",undefined,404);
  assert.equal((await request(`/organizations/${a.id}`)).summary,undefined,"deletion removes cached organization excerpts");
  // In-flight analysis cannot restore a deleted workshop or its organization content.
  const inFlight=fetch(base+`/organizations/${a.id}/summary`,{method:"POST"});
  await sleep(400);
  await request(`/workshops/${second.code}`,"DELETE",{confirmCode:second.code},204);
  const race=await inFlight;
  assert.ok([400,409].includes(race.status),`Expected stale/deleted snapshot rejection, got ${race.status}`);
  assert.equal((await request(`/organizations/${a.id}`)).summary,undefined);
  console.log("Verified complete pagination, confirmation enforcement, deletion and in-flight organization analysis protection.");
  await writeFile("generated-artifacts/knowledge-verification.json",JSON.stringify({run,organizations,verifiedAt:new Date().toISOString()},null,2));
}finally{
  for(const code of workshops){
    const response=await fetch(base+`/workshops/${code}`,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirmCode:code})});
    if(![204,404].includes(response.status))console.error("Could not remove disposable verification session:",code,response.status);
  }
}
