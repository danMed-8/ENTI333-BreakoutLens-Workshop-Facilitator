import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db,pool,accountsTable,membershipsTable,organizationsTable } from "@workspace/db";
import { eq,inArray } from "drizzle-orm";
import { runAsActor,tokenHash,type UserActor } from "./access-context";
import { createOrganization,getOrganization,organizationSources,organizationFingerprint,saveOrganizationSummary,type OrgSummary } from "./organization-store";
import { saveNewWorkshop,browseLibrary,mutateWorkshop,deleteWorkshop,getWorkshop } from "./workshop-store";
import { unlockRoom,changeRoomPassword } from "./room-password";
import { switchStage } from "./stage-navigation";
import { summarizeOrganization } from "./organization-summary";

test("filters, reversible stages, and authorization-scoped knowledge",async(t)=>{
  const suffix=randomUUID();
  const person=(label:string):UserActor=>({kind:"user",userId:`usability-${label}-${suffix}`,email:`${label}-${suffix}@example.invalid`,name:label,sessionHash:tokenHash(`${label}-${suffix}`),permission:"read"});
  const host=person("host"),admin=person("admin");
  const as=<T>(a:UserActor,fn:()=>T,permission:UserActor["permission"]="read",roomId?:string)=>runAsActor({...a,permission,roomId},fn);
  let orgId="";const codes:string[]=[];
  try{
    await db.insert(accountsTable).values([host,admin].map(a=>({userId:a.userId,email:a.email,name:a.name})));
    orgId=(await as(host,()=>createOrganization({name:`Regression ${suffix}`}))).id;
    await db.insert(membershipsTable).values({organizationId:orgId,userId:admin.userId,role:"admin"});
    const w=await as(host,()=>saveNewWorkshop({title:`Alpha ${suffix}`,topic:"Transit planning",persona:"Coach",organizationId:orgId,
      tags:["Transit","Budget"],status:"completed",roomCount:2,stages:["Ideas","Challenge","Actions"]},doc=>{
        doc.rooms.forEach((r,i)=>r.submissions.push({id:randomUUID(),content:i?"LOCKED_MARKER":"READABLE_MARKER",contributor:"Fixture",participantId:"fixture",stage:0,createdAt:new Date().toISOString()}));
      }));
    codes.push(w.code);
    for(let i=0;i<13;i++){
      const extra=await as(host,()=>saveNewWorkshop({title:`Other ${suffix} ${i}`,topic:"Other topic",persona:"Coach",organizationId:orgId,tags:["Other"],status:"active",roomCount:2,stages:["Ideas"]}));
      codes.push(extra.code);
    }
    await t.test("combined filters, normalized tags and pagination use authorized metadata",async()=>{
      const result=await as(admin,()=>browseLibrary({organizationId:orgId,q:"Alpha",tag:"#tRaNsIt",status:"completed"}));
      assert.equal(result.total,1);assert.equal(result.items[0].code,w.code);
      assert(result.availableTags.includes("Transit"));
      assert.equal((await as(admin,()=>browseLibrary({organizationId:orgId,tag:"Other",page:2,pageSize:12}))).items.length,1);
      assert.equal((await as(admin,()=>browseLibrary({organizationId:orgId,q:"LOCKED_MARKER"}))).total,0);
      assert.equal((await as(admin,()=>browseLibrary({tag:"' OR 1=1 --"}))).total,0);
    });
    await t.test("organizer can return to earlier stages without moving prior notes",async()=>{
      await as(host,()=>mutateWorkshop(w.code,doc=>switchStage(doc,{stageIndex:2,expectedStage:0})),"organize");
      const back=await as(host,()=>mutateWorkshop(w.code,doc=>switchStage(doc,{stageIndex:0,expectedStage:2})),"organize");
      assert.equal(back.currentStage,0);assert.equal(back.rooms[0].submissions[0].stage,0);
      await assert.rejects(()=>as(host,()=>mutateWorkshop(w.code,doc=>switchStage(doc,{stageIndex:9})),"organize"),{status:400});
      await assert.rejects(()=>as(host,()=>mutateWorkshop(w.code,doc=>switchStage(doc,{stageIndex:1,expectedStage:2})),"organize"),{status:409});
      await assert.rejects(()=>as(admin,()=>mutateWorkshop(w.code,doc=>switchStage(doc,{stageIndex:1})),"organize"),{status:403});
    });
    await t.test("partial snapshots exclude locked sources and cannot cross login or changed grants",async()=>{
      assert.equal((await as(admin,()=>organizationSources(orgId))).workshops.length,0);
      await as(admin,()=>unlockRoom(w.code,"1",w.initialRoomPasswords![0].password),"unlock","1");
      const source=await as(admin,()=>organizationSources(orgId));
      assert.equal(source.coverage.includedRooms,1);assert.equal(source.coverage.excludedRooms,27);
      assert.equal(source.coverage.excludedSessions,13);
      assert(!JSON.stringify(source.workshops).includes("LOCKED_MARKER"));
      const organization=await as(admin,()=>getOrganization(orgId));
      let providerCalled=false;
      const generated=await summarizeOrganization(organization,source.workshops,async(instruction,data)=>{
        providerCalled=true;
        assert(instruction.includes("Excluded records were NOT examined"));
        assert(!JSON.stringify(data).includes("LOCKED_MARKER"));
        assert(JSON.stringify(data).includes("READABLE_MARKER"));
        return {title:"Partial",overview:"Only available sources",recurringThemes:[],openGaps:[],decisionsIdeas:[],evolution:[],limitations:[]};
      });
      assert(providerCalled);assert(generated.coverage?.partial);
      assert(generated.limitations.some(l=>l.includes("PARTIAL COVERAGE")));
      const summary:OrgSummary={title:"Partial",overview:"READABLE_MARKER",recurringThemes:[],openGaps:[],decisionsIdeas:[],evolution:[],
        limitations:["Only readable sources"],source:"deterministic",generatedAt:new Date().toISOString(),stale:false,
        fingerprint:organizationFingerprint(source.workshops),workshopCodes:[w.code],coverage:source.coverage};
      const saved=await as(admin,()=>saveOrganizationSummary(orgId,summary));
      assert.equal(saved.summary?.overview,"READABLE_MARKER");
      assert.equal((await as(host,()=>getOrganization(orgId))).summary,undefined);
      assert.equal((await as({...admin,sessionHash:tokenHash("other-login")},()=>getOrganization(orgId))).summary,undefined);
      await as(host,()=>changeRoomPassword(w.code,"1","new-fixture-password"),"organize");
      assert.equal((await as(admin,()=>getOrganization(orgId))).summary,undefined);
      await assert.rejects(()=>as(admin,()=>saveOrganizationSummary(orgId,summary)),{status:409});
      assert.equal((await as(host,()=>getWorkshop(w.code))).rooms[0].submissions.length,1);
    });
  }finally{
    for(const code of codes)await as(host,()=>deleteWorkshop(code,code),"organize");
    if(orgId)await db.delete(organizationsTable).where(eq(organizationsTable.id,orgId));
    await db.delete(accountsTable).where(inArray(accountsTable.userId,[host.userId,admin.userId]));
  }
});
test.after(()=>pool.end());
