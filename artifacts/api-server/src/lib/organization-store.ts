import { createHash,randomUUID } from "node:crypto";
import { db,organizationsTable,workshopsTable,membershipsTable } from "@workspace/db";
import { eq,asc,and,sql } from "drizzle-orm";
import { GetOrganizationResponse } from "@workspace/api-zod";
import type { z } from "zod/v4";
import { readWorkshop,type Workshop,HttpError } from "./workshop-store";
import { analysisFingerprint } from "./evidence";
import { lockKnowledge,type KnowledgeTransaction } from "./knowledge-lock";
import { membership,organizationScope,workshopAccess } from "./access-policy";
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
  const rows=await organizationRows(id,tx);
  for(const row of rows)if(!(await workshopAccess(row,tx)).canReadAllRecords)throw new HttpError(403,"Unlock every source room before generating this organization's knowledge summary.");
  return rows.map(r=>readWorkshop(r.document,r.organizationId));
}
export function organizationFingerprint(workshops:Workshop[]){
  return createHash("sha256").update(JSON.stringify(workshops.map(w=>({
    code:w.code,title:w.title,tags:w.tags,status:w.status,createdAt:w.createdAt,fingerprint:analysisFingerprint(w),
  })))).digest("hex");
}
export async function getOrganization(id:string):Promise<Organization>{
  const m=await membership(id);
  const [row]=await db.select().from(organizationsTable).where(eq(organizationsTable.id,id));
  if(!row)throw new HttpError(404,"Organization not found.");
  const rows=await organizationRows(id),workshops=rows.map(r=>readWorkshop(r.document,r.organizationId));
  let summaryLocked=false;
  for(const source of rows)if(!(await workshopAccess(source)).canReadAllRecords){summaryLocked=true;break;}
  const result=GetOrganizationResponse.parse({...row,role:m.role,summaryLocked,createdAt:row.createdAt.toISOString(),workshopCount:workshops.length,summary:summaryLocked?undefined:row.summary||undefined});
  if(result.summary){
    if(result.summary.workshopCodes.some(code=>!workshops.some(w=>w.code===code)))delete result.summary;
    else result.summary.stale=result.summary.fingerprint!==organizationFingerprint(workshops);
  }
  return result;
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
    if(organizationFingerprint(current)!==summary.fingerprint)throw new HttpError(409,"Organization sessions changed during analysis. Generate again to use the current library.");
    await tx.update(organizationsTable).set({summary}).where(eq(organizationsTable.id,id));
  });
  return getOrganization(id);
}
