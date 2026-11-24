import { createHash,randomUUID } from "node:crypto";
import { db,organizationsTable,workshopsTable } from "@workspace/db";
import { eq,asc,count } from "drizzle-orm";
import { GetOrganizationResponse } from "@workspace/api-zod";
import type { z } from "zod/v4";
import { readWorkshop,type Workshop,HttpError } from "./workshop-store";
import { analysisFingerprint } from "./evidence";
import { lockKnowledge,type KnowledgeTransaction } from "./knowledge-lock";

export type Organization=z.infer<typeof GetOrganizationResponse>;
export type OrgSummary=NonNullable<Organization["summary"]>;
export async function organizationWorkshops(id:string,tx:Pick<KnowledgeTransaction,"select">=db){
  const rows=await tx.select().from(workshopsTable).where(eq(workshopsTable.organizationId,id)).orderBy(asc(workshopsTable.createdAt),asc(workshopsTable.id));
  return rows.map(r=>readWorkshop(r.document,r.organizationId));
}
export function organizationFingerprint(workshops:Workshop[]){
  return createHash("sha256").update(JSON.stringify(workshops.map(w=>({
    code:w.code,title:w.title,tags:w.tags,status:w.status,createdAt:w.createdAt,fingerprint:analysisFingerprint(w),
  })))).digest("hex");
}
export async function getOrganization(id:string):Promise<Organization>{
  const [row]=await db.select().from(organizationsTable).where(eq(organizationsTable.id,id));
  if(!row)throw new HttpError(404,"Organization not found.");
  const workshops=await organizationWorkshops(id);
  const result=GetOrganizationResponse.parse({...row,createdAt:row.createdAt.toISOString(),workshopCount:workshops.length,summary:row.summary||undefined});
  if(result.summary){
    if(result.summary.workshopCodes.some(code=>!workshops.some(w=>w.code===code)))delete result.summary;
    else result.summary.stale=result.summary.fingerprint!==organizationFingerprint(workshops);
  }
  return result;
}
export async function listOrganizations(){
  const [orgs,counts]=await Promise.all([
    db.select().from(organizationsTable).orderBy(asc(organizationsTable.name)),
    db.select({id:workshopsTable.organizationId,value:count()}).from(workshopsTable).groupBy(workshopsTable.organizationId),
  ]);
  // Summaries are fetched on the organization page, not leaked into every menu.
  return orgs.map(row=>GetOrganizationResponse.parse({...row,summary:undefined,createdAt:row.createdAt.toISOString(),
    workshopCount:counts.find(c=>c.id===row.id)?.value||0}));
}
export async function createOrganization(input:{name:string;description?:string}){
  const name=input.name.trim();
  if(!name)throw new HttpError(400,"Enter an organization name.");
  const id=randomUUID();
  await db.insert(organizationsTable).values({id,name,description:input.description?.trim()||""});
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
