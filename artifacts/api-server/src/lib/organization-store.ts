import { createHash,randomUUID } from "node:crypto";
import { db,organizationsTable,workshopsTable,membershipsTable,summarySnapshotsTable,roomPasswordsTable } from "@workspace/db";
import { eq,asc,and,sql } from "drizzle-orm";
import { GetOrganizationResponse } from "@workspace/api-zod";
import type { z } from "zod/v4";
import { readWorkshop,type Workshop,HttpError } from "./workshop-store";
import { analysisFingerprint } from "./evidence";
import { lockKnowledge,type KnowledgeTransaction } from "./knowledge-lock";
import { membership,organizationScope,workshopAccess,workshopForActor } from "./access-policy";
import { userActor } from "./access-context";

export type Organization=z.infer<typeof GetOrganizationResponse>;
export type OrgSummary=NonNullable<Organization["summary"]>;
async function organizationRows(id:string,tx:Pick<KnowledgeTransaction,"select">=db){
  await membership(id,false,tx);
  return tx.select().from(workshopsTable).where(and(await organizationScope(tx),
    sql`(${workshopsTable.organizationId}=${id} or exists(select 1 from breakout_workshop_organizations p where p.workshop_id=${workshopsTable.id} and p.organization_id=${id}))`
  )).orderBy(asc(workshopsTable.createdAt),asc(workshopsTable.id));
}
export async function organizationWorkshops(id:string,tx:Pick<KnowledgeTransaction,"select">=db){
  const m=await membership(id,true,tx);
  if(m.subscriptionStatus!=="demo-active")throw new HttpError(403,"Activate the demo subscription to generate organization knowledge.");
  return (await organizationSources(id,tx)).workshops;
}
export async function organizationSources(id:string,tx:Pick<KnowledgeTransaction,"select">=db){
  const rows=await organizationRows(id,tx);
  const workshops:Workshop[]=[];
  let includedRooms=0,excludedRooms=0;
  const scope:unknown[]=[];
  for(const row of rows){
    const original=readWorkshop(row.document,row.organizationId);
    const access=await workshopAccess(row,tx);
    const projected=await workshopForActor(original,row,tx);
    projected.rooms=projected.rooms.filter(r=>access.canOrganize||access.unlocked.has(r.id));
    includedRooms+=projected.rooms.length;
    excludedRooms+=original.rooms.length-projected.rooms.length;
    const versions=await tx.select({roomId:roomPasswordsTable.roomId,version:roomPasswordsTable.version}).from(roomPasswordsTable).where(eq(roomPasswordsTable.workshopId,row.id));
    scope.push([row.id,original.rooms.map(r=>r.id),projected.rooms.map(r=>[r.id,versions.find(v=>v.roomId===r.id)?.version])]);
    if(projected.rooms.length)workshops.push(projected);
  }
  const a=userActor();
  const scopeKey=createHash("sha256").update(JSON.stringify([a.userId,a.sessionHash,scope])).digest("hex");
  return {workshops,coverage:{includedRooms,excludedRooms,includedSessions:workshops.length,
    excludedSessions:rows.length-workshops.length,partial:excludedRooms>0,scopeKey}};
}
export function organizationFingerprint(workshops:Workshop[]){
  return createHash("sha256").update(JSON.stringify(workshops.map(w=>({
    code:w.code,title:w.title,tags:w.tags,status:w.status,createdAt:w.createdAt,fingerprint:analysisFingerprint(w),
  })))).digest("hex");
}
export async function getOrganization(id:string):Promise<Organization>{
  return db.transaction(async tx=>{
  await lockKnowledge(tx);
  const m=await membership(id,false,tx);
  const [row]=await tx.select().from(organizationsTable).where(eq(organizationsTable.id,id));
  if(!row)throw new HttpError(404,"Organization not found.");
  const {workshops,coverage}=await organizationSources(id,tx);
  const [snapshot]=await tx.select().from(summarySnapshotsTable).where(and(eq(summarySnapshotsTable.organizationId,id),eq(summarySnapshotsTable.scopeKey,coverage.scopeKey)));
  const result=GetOrganizationResponse.parse({...row,role:m.role,coverage,summaryLocked:false,createdAt:row.createdAt.toISOString(),
    workshopCount:coverage.includedSessions+coverage.excludedSessions,
    summary:snapshot?.summary||undefined});
  if(result.summary){
    if(result.summary.workshopCodes.some(code=>!workshops.some(w=>w.code===code)))delete result.summary;
    else result.summary.stale=result.summary.fingerprint!==organizationFingerprint(workshops);
  }
  return result;
  });
}
export async function listOrganizations(){
  const a=userActor();
  const orgs=await db.select({org:organizationsTable,role:membershipsTable.role}).from(organizationsTable)
    .innerJoin(membershipsTable,eq(membershipsTable.organizationId,organizationsTable.id))
    .where(eq(membershipsTable.userId,a.userId)).orderBy(asc(organizationsTable.name));
  return Promise.all(orgs.map(async({org:row,role})=>GetOrganizationResponse.parse({...row,role,summary:undefined,createdAt:row.createdAt.toISOString(),
    workshopCount:(await organizationRows(row.id)).length})));
}
export async function createOrganization(input:{name:string;description?:string}){
  const name=input.name.trim();
  if(!name)throw new HttpError(400,"Enter an organization name.");
  const id=randomUUID();
  const a=userActor();
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    await tx.insert(organizationsTable).values({id,name,description:input.description?.trim()||"",createdBy:a.userId,subscriptionStatus:"demo-active"});
    await tx.insert(membershipsTable).values({organizationId:id,userId:a.userId,role:"admin"});
  });
  return getOrganization(id);
}
export async function saveOrganizationSummary(id:string,summary:OrgSummary){
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [org]=await tx.select({id:organizationsTable.id}).from(organizationsTable).where(eq(organizationsTable.id,id)).for("update");
    if(!org)throw new HttpError(404,"Organization not found.");
    const current=await organizationWorkshops(id,tx);
    const {coverage}=await organizationSources(id,tx);
    if(!summary.coverage||summary.coverage.scopeKey!==coverage.scopeKey)throw new HttpError(409,"Room access changed during analysis. Generate again with your current access.");
    if(organizationFingerprint(current)!==summary.fingerprint)throw new HttpError(409,"Organization sessions changed during analysis. Generate again to use the current library.");
    await tx.insert(summarySnapshotsTable).values({organizationId:id,scopeKey:coverage.scopeKey,summary})
      .onConflictDoUpdate({target:[summarySnapshotsTable.organizationId,summarySnapshotsTable.scopeKey],set:{summary,createdAt:new Date()}});
    // Partial records never overwrite the shared full-coverage snapshot.
    if(!coverage.partial)await tx.update(organizationsTable).set({summary}).where(eq(organizationsTable.id,id));
  });
  return getOrganization(id);
}
