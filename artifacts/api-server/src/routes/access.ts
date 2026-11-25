import { Router,type IRouter,type Request } from "express";
import { z } from "zod/v4";
import { db,membershipsTable,accountsTable,organizationsTable,roomGrantsTable } from "@workspace/db";
import { eq,and } from "drizzle-orm";
import { GetAccountResponse,ListOrganizationMembersResponse,InviteOrganizationMemberBody,
  InviteOrganizationMemberResponse,UpdateSubscriptionStubBody,AcceptAccessInvitationBody,
  AcceptAccessInvitationResponse,UnlockRoomBody,ChangeRoomPasswordBody,GetWorkshopResponse } from "@workspace/api-zod";
import { userActor } from "../lib/access-context";
import { membership } from "../lib/access-policy";
import { listOrganizations,getOrganization } from "../lib/organization-store";
import { getWorkshop,HttpError } from "../lib/workshop-store";
import { inviteMember,inviteWorkshopOrganization,acceptInvitation,removeWorkshopOrganization } from "../lib/access-invitations";
import { unlockRoom,changeRoomPassword } from "../lib/room-password";
import { lockKnowledge } from "../lib/knowledge-lock";

const router:IRouter=Router();
const param=(req:Request,key:string)=>z.string().min(1).max(160).parse(req.params[key]);
router.get("/me",async(_req,res):Promise<void>=>{
  const a=userActor();
  res.json(GetAccountResponse.parse({userId:a.userId,email:a.email,name:a.name,organizations:await listOrganizations()}));
});
router.get("/organizations/:organizationId/members",async(req,res):Promise<void>=>{
  const id=param(req,"organizationId");await membership(id,true);
  const rows=await db.select({userId:accountsTable.userId,email:accountsTable.email,name:accountsTable.name,role:membershipsTable.role})
    .from(membershipsTable).innerJoin(accountsTable,eq(accountsTable.userId,membershipsTable.userId)).where(eq(membershipsTable.organizationId,id));
  res.json(ListOrganizationMembersResponse.parse(rows));
});
router.delete("/organizations/:organizationId/members/:memberUserId",async(req,res):Promise<void>=>{
  const id=param(req,"organizationId"),memberUserId=param(req,"memberUserId");
  await db.transaction(async tx=>{
    await lockKnowledge(tx);await membership(id,true,tx);
    const rows=await tx.select().from(membershipsTable).where(eq(membershipsTable.organizationId,id));
    const target=rows.find(r=>r.userId===memberUserId);
    if(!target)throw new HttpError(404,"Member not found.");
    if(target.role==="admin"&&rows.filter(r=>r.role==="admin").length===1)throw new HttpError(409,"The last organization administrator cannot be removed.");
    await tx.delete(membershipsTable).where(and(eq(membershipsTable.organizationId,id),eq(membershipsTable.userId,memberUserId)));
    await tx.delete(roomGrantsTable).where(eq(roomGrantsTable.userId,memberUserId));
  });
  res.status(204).end();
});
router.post("/organizations/:organizationId/invitations",async(req,res):Promise<void>=>{
  const id=param(req,"organizationId"),input=InviteOrganizationMemberBody.parse(req.body);
  res.status(201).json(InviteOrganizationMemberResponse.parse(await inviteMember(id,input.email)));
});
router.patch("/organizations/:organizationId/subscription-stub",async(req,res):Promise<void>=>{
  const id=param(req,"organizationId"),{status}=UpdateSubscriptionStubBody.parse(req.body);
  await db.transaction(async tx=>{
    await lockKnowledge(tx);await membership(id,true,tx);
    await tx.update(organizationsTable).set({subscriptionStatus:status}).where(eq(organizationsTable.id,id));
  });
  res.json(await getOrganization(id));
});
router.post("/invitations/accept",async(req,res):Promise<void>=>{
  const input=AcceptAccessInvitationBody.parse(req.body);
  res.json(AcceptAccessInvitationResponse.parse(await acceptInvitation(input.token,input.organizationId)));
});
router.post("/workshops/:code/organization-invitations",async(req,res):Promise<void>=>{
  res.status(201).json(InviteOrganizationMemberResponse.parse(await inviteWorkshopOrganization(param(req,"code"))));
});
router.delete("/workshops/:code/participant-organizations/:participantOrganizationId",async(req,res):Promise<void>=>{
  const code=param(req,"code");
  await removeWorkshopOrganization(code,param(req,"participantOrganizationId"));
  res.json(GetWorkshopResponse.parse(await getWorkshop(code)));
});
router.post("/workshops/:code/rooms/:roomId/unlock",async(req,res):Promise<void>=>{
  const code=param(req,"code"),roomId=param(req,"roomId"),{password}=UnlockRoomBody.parse(req.body);
  await unlockRoom(code,roomId,password);res.json(GetWorkshopResponse.parse(await getWorkshop(code)));
});
router.patch("/workshops/:code/rooms/:roomId/password",async(req,res):Promise<void>=>{
  const code=param(req,"code"),roomId=param(req,"roomId"),{password}=ChangeRoomPasswordBody.parse(req.body);
  await changeRoomPassword(code,roomId,password);res.json(GetWorkshopResponse.parse(await getWorkshop(code)));
});
export default router;
