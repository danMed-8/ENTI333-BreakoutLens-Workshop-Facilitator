import test from "node:test";
import assert from "node:assert/strict";
import { customFetch,ApiError } from "../src/custom-fetch";

test("GET requests have a deadline and forward external cancellation",async t=>{
  const original=globalThis.fetch;
  t.mock.timers.enable({apis:["setTimeout"]});
  let signal:AbortSignal|undefined;
  globalThis.fetch=async(_input,init)=>new Promise((_resolve,reject)=>{
    signal=init?.signal as AbortSignal;
    if(signal.aborted)reject(signal.reason);
    else signal.addEventListener("abort",()=>reject(signal!.reason),{once:true});
  });
  try{
    const request=customFetch("https://example.invalid/api/workshops/TEST");
    const rejected=assert.rejects(request,{name:"TimeoutError"});
    t.mock.timers.tick(20000);
    await rejected;
    assert(signal?.aborted);
    const external=new AbortController();
    const cancelled=customFetch("https://example.invalid/api/workshops/TEST",{signal:external.signal});
    const aborted=assert.rejects(cancelled,{name:"AbortError"});
    external.abort();await aborted;
  }finally{globalThis.fetch=original;t.mock.timers.reset();}
});

test("mutations are not retried after uncertain failures",async()=>{
  const original=globalThis.fetch;let count=0;
  globalThis.fetch=async()=>{count++;return new Response(JSON.stringify({error:"temporary outage"}),{status:503,headers:{"content-type":"application/json"}});};
  try{
    await assert.rejects(()=>customFetch("https://example.invalid/api/notes",{method:"POST",body:'{"content":"note"}'}),e=>e instanceof ApiError&&e.status===503);
    assert.equal(count,1);
  }finally{globalThis.fetch=original;}
});
