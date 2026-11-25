import { randomBytes } from "node:crypto";
import { db,invitationsTable,membershipsTable,organizationsTable,workshopsTable,workshopOrganizationsTable,roomGrantsTable } from "@workspace/db";
import { eq,and,sql } from "drizzle-orm";
import { userActor,tokenHash } from "./access-context";
import { membership,authorizeWorkshop } from "./access-policy";
import { lockKnowledge } from "./knowledge-lock";
import { HttpError } from "./http-error";

export async function inviteMember(organizationId:string,email:string){
  const a=userActor(),token=randomBytes(32).toString("base64url"),expiresAt=new Date(Date.now()+72*3600000);
  await db.transaction(async tx=>{
    await lockKnowledge(tx);await membership(organizationId,true,tx);
    await tx.insert(invitationsTable).values({tokenHash:tokenHash(token),kind:"org-member",organizationId,email:email.trim().toLowerCase(),createdBy:a.userId,expiresAt});
  });
  return {token,expiresAt:expiresAt.toISOString()};
}
export async function inviteWorkshopOrganization(code:string){
  const a=userActor(),token=randomBytes(32).toString("base64url"),expiresAt=new Date(Date.now()+72*3600000);
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [row]=await tx.select().from(workshopsTable).where(eq(workshopsTable.code,code.toUpperCase()));
    if(!row)throw new HttpError(404,"Session not found.");
    if(!(await authorizeWorkshop(row,tx)).canOrganize)throw new HttpError(403,"Only the original organizer can invite organizations.");
    await tx.insert(invitationsTable).values({tokenHash:tokenHash(token),kind:"workshop-org",workshopId:row.id,createdBy:a.userId,expiresAt});
  });
  return {token,expiresAt:expiresAt.toISOString()};
}
export async function acceptInvitation(token:string,organizationId?:string){
  const a=userActor();
  return db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [inv]=await tx.select().from(invitationsTable).where(eq(invitationsTable.tokenHash,tokenHash(token))).for("update");
    if(!inv||inv.acceptedAt||inv.expiresAt.getTime()<Date.now())throw new HttpError(404,"Invitation is invalid, expired or already used.");
    if(inv.kind==="org-member"){
      if(inv.email!==a.email||!inv.organizationId)throw new HttpError(403,"Sign in with the verified email address this invitation was issued to.");
      const [inviter]=await tx.select().from(membershipsTable).where(and(eq(membershipsTable.organizationId,inv.organizationId),eq(membershipsTable.userId,inv.createdBy),eq(membershipsTable.role,"admin")));
      if(!inviter)throw new HttpError(404,"Invitation is no longer valid.");
      await tx.insert(membershipsTable).values({organizationId:inv.organizationId,userId:a.userId,role:"member"}).onConflictDoNothing();
      await tx.update(invitationsTable).set({acceptedAt:new Date()}).where(eq(invitationsTable.tokenHash,inv.tokenHash));
      return {kind:"org-member" as const,organizationId:inv.organizationId};
    }
    if(!organizationId||!inv.workshopId)throw new HttpError(400,"Choose an organization you administer to accept this collaboration invitation.");
    const m=await membership(organizationId,true,tx);
    if(m.subscriptionStatus!=="demo-active")throw new HttpError(403,"Activate the accepting organization's demo subscription first.");
    const [w]=await tx.select().from(workshopsTable).where(eq(workshopsTable.id,inv.workshopId));
    if(!w?.organizerUserId||!w.organizationId||w.organizerUserId!==inv.createdBy)throw new HttpError(404,"Invitation is no longer valid.");
    const [owner]=await tx.select().from(organizationsTable).where(eq(organizationsTable.id,w.organizationId));
    const [organizerMembership]=await tx.select().from(membershipsTable).where(and(eq(membershipsTable.organizationId,w.organizationId),eq(membershipsTable.userId,inv.createdBy)));
    if(owner?.subscriptionStatus!=="demo-active"||!organizerMembership)throw new HttpError(404,"Invitation is no longer valid.");
    if(organizationId===w.organizationId)throw new HttpError(400,"This organization already owns the session.");
    await tx.insert(workshopOrganizationsTable).values({workshopId:w.id,organizationId}).onConflictDoNothing();
    await tx.update(invitationsTable).set({acceptedAt:new Date()}).where(eq(invitationsTable.tokenHash,inv.tokenHash));
    await tx.update(organizationsTable).set({summary:null}).where(sql`${organizationsTable.summary}->'workshopCodes' ? ${w.code}`);
    return {kind:"workshop-org" as const,organizationId,workshopCode:w.code};
  });
}
export async function removeWorkshopOrganization(code:string,organizationId:string){
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [w]=await tx.select().from(workshopsTable).where(eq(workshopsTable.code,code.toUpperCase()));
    if(!w)throw new HttpError(404,"Session not found.");
    if(!(await authorizeWorkshop(w,tx)).canOrganize)throw new HttpError(403,"Only the original organizer can revoke collaboration.");
    if(w.organizationId===organizationId)throw new HttpError(400,"The owner organization cannot be removed.");
    await tx.delete(workshopOrganizationsTable).where(and(eq(workshopOrganizationsTable.workshopId,w.id),eq(workshopOrganizationsTable.organizationId,organizationId)));
    await tx.delete(roomGrantsTable).where(eq(roomGrantsTable.workshopId,w.id));
    await tx.update(organizationsTable).set({summary:null}).where(sql`${organizationsTable.summary}->'workshopCodes' ? ${w.code}`);
  });
}
