import { strict as assert } from "node:assert";
import { test } from "node:test";
import { splitMeetingNotes } from "./meeting-import";
import { validateFlowStructure } from "./flow-structure";
import { roomCoachFingerprint,scheduleCoachChecks,COACH_COOLDOWN_MS,COACH_DEBOUNCE_MS } from "./coach-state";
import type { Workshop } from "./workshop-store";
import { fallbackOutputDocument,contributorRecord } from "./output-fallback";

const fixture=():Workshop=>({
  id:"test",code:"TEST12",title:"Safety planning",topic:"Design a safe community kitchen",persona:"Practical coach",
  stages:["Explore","Decide"],currentStage:0,curveballs:[],createdAt:"2026-11-24T00:00:00Z",updatedAt:"2026-11-24T00:00:00Z",
  rooms:[{id:"1",name:"Room 1",notes:[],submissions:[{id:"a",content:"Keep allergen preparation separate.",contributor:"Contributor",participantId:"p",stage:0,createdAt:"2026-11-24T00:00:00Z"}]}],
});
test("imports split losslessly, including speaker labels, whitespace and emoji boundaries",()=>{
  for(const value of ["  Alex: Hello\nSam: Hi!  ","a".repeat(3999)+"🧠"+"b".repeat(9000),("A: Some observations.\r\nB: A reply.\r\n").repeat(1200)]){
    const parts=splitMeetingNotes(value);
    assert.equal(parts.join(""),value);
    assert.ok(parts.every(p=>p.length<=4000));
    assert.ok(parts.every(p=>!(/[\uD800-\uDBFF]$/.test(p)||/^[\uDC00-\uDFFF]/.test(p))));
  }
});
test("flow validation rejects duplicate IDs, cycles, invalid edges and disconnected branches",()=>{
  assert.doesNotThrow(()=>validateFlowStructure({nodes:[{id:"a"},{id:"b"},{id:"c"}],edges:[{from:"a",to:"b"},{from:"a",to:"c"},{from:"b",to:"c"}]}));
  for(const flow of [
    {nodes:[{id:"a"},{id:"a"}],edges:[]},
    {nodes:[{id:"a"},{id:"b"}],edges:[{from:"a",to:"b"},{from:"b",to:"a"}]},
    {nodes:[{id:"a"},{id:"b"}],edges:[{from:"a",to:"missing"}]},
    {nodes:[{id:"a"},{id:"b"}],edges:[]},
    {nodes:[{id:"a"},{id:"b"},{id:"c"}],edges:[{from:"a",to:"b"},{from:"b",to:"c"},{from:"c",to:"b"}]},
  ])assert.throws(()=>validateFlowStructure(flow));
});
test("coach is opt-in, debounced, bounded and insensitive to heartbeats/AI notes",()=>{
  const w=fixture(),r=w.rooms[0],time=Date.parse("2026-11-24T01:00:00Z");
  scheduleCoachChecks(w,time);assert.equal(r.coach,undefined);
  const fp=roomCoachFingerprint(w,r);
  w.updatedAt="changed";
  r.listening={status:"paused",captureId:"mic",startedAt:"now",lastSeenAt:"changed"};
  r.notes.push({summary:"summary",coaching:"coach",questions:["q1","q2"],keyPoints:[],stage:0,source:"ai",createdAt:"now"});
  assert.equal(roomCoachFingerprint(w,r),fp);
  r.coach={enabled:true,status:"idle"};scheduleCoachChecks(w,time);
  assert.equal(r.coach.status,"pending");
  assert.equal(Date.parse(r.coach.dueAt!),time+COACH_DEBOUNCE_MS);
  r.submissions[0].content+=" Add labeled storage.";
  scheduleCoachChecks(w,time+5000);
  assert.equal(Date.parse(r.coach.dueAt!),time+COACH_DEBOUNCE_MS,"continuous input does not postpone indefinitely");
  r.coach.lastStartedAt=new Date(time).toISOString();
  r.submissions[0].content+=" New question.";
  scheduleCoachChecks(w,time+10000);
  assert.equal(Date.parse(r.coach.dueAt!),time+COACH_COOLDOWN_MS);
  r.coach.lastFingerprint=roomCoachFingerprint(w,r);delete r.coach.pendingFingerprint;r.coach.status="dismissed";
  scheduleCoachChecks(w,time+COACH_COOLDOWN_MS+1);
  assert.equal(r.coach.status,"dismissed","unchanged dismissed input is not checked again");
  r.coach.enabled=false;r.submissions[0].content+=" More notes.";
  scheduleCoachChecks(w,time+500000);assert.equal(r.coach.pendingFingerprint,undefined);
});
test("no-provider minutes and technical documentation retain their structure without inventing decisions",()=>{
  const w=fixture();
  w.rooms[0].submissions.push({...w.rooms[0].submissions[0],id:"b",source:"external",contributor:"Unverified source label",participantId:"import"});
  assert.ok(!contributorRecord(w).includes("Unverified source label"));
  const minutes=fallbackOutputDocument(w,"meeting-minutes",[]);
  assert.deepEqual(minutes.sections.map(s=>s.heading),["Attendees / rooms","Key discussion points","Recorded decisions","Action items and open follow-up"]);
  assert.equal(minutes.nextSteps.length,0);
  assert.ok(minutes.sections[1].evidence.every(e=>w.rooms[0].submissions.some(s=>s.id===e.submissionId&&s.content.startsWith(e.quote))));
  const technical=fallbackOutputDocument(w,"technical-docs",[]);
  assert.equal(technical.sections.length,5);
  assert.ok(technical.sections.some(s=>s.heading==="Edge cases"));
  assert.ok(technical.executiveSummary.includes("deterministic"));
});
