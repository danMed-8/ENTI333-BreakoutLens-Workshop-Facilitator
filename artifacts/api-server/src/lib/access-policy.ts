import { db,membershipsTable,organizationsTable,workshopsTable,workshopOrganizationsTable,roomGrantsTable,roomPasswordsTable } from "@workspace/db";
import { eq,and,inArray,gt,or,sql,isNotNull } from "drizzle-orm";
import { actor,userActor } from "./access-context";
import { HttpError } from "./http-error";
import type { KnowledgeTransaction } from "./knowledge-lock";
import type { Workshop } from "./workshop-store";
type Reader=Pick<KnowledgeTransaction,"select">;
type WorkshopRow=typeof workshopsTable.$inferSelect;

export async function membership(organizationId:string,admin=false,reader:Reader=db){
  const a=userActor();
  const [row]=await reader.select({role:membershipsTable.role,subscriptionStatus:organizationsTable.subscriptionStatus})
    .from(membershipsTable).innerJoin(organizationsTable,eq(organizationsTable.id,membershipsTable.organizationId))
    .where(and(eq(membershipsTable.organizationId,organizationId),eq(membershipsTable.userId,a.userId)));
  if(!row||(admin&&row.role!=="admin"))throw new HttpError(404,"Organization not found or access is not permitted.");
  return row;
}
export async function eligibleOrganizationIds(reader:Reader=db){
  const a=userActor();
  const rows=await reader.select({id:membershipsTable.organizationId}).from(membershipsTable)
    .innerJoin(organizationsTable,eq(organizationsTable.id,membershipsTable.organizationId))
    .where(and(eq(membershipsTable.userId,a.userId),eq(organizationsTable.subscriptionStatus,"demo-active")));
  return rows.map(r=>r.id);
}
export async function organizationScope(reader:Reader=db){
  const ids=await eligibleOrganizationIds(reader);
  if(!ids.length)return sql`false`;
  return and(isNotNull(workshopsTable.organizerUserId),
    sql`exists (select 1 from ${organizationsTable} owner_org where owner_org.id=${workshopsTable.organizationId} and owner_org.subscription_status='demo-active')`,
    or(inArray(workshopsTable.organizationId,ids),
      sql`exists (select 1 from ${workshopOrganizationsTable} p where p.workshop_id=${workshopsTable.id} and p.organization_id in ${ids})`));
}
export async function workshopAccess(row:WorkshopRow,reader:Reader=db){
  const a=actor();
  if(!row.organizationId||!row.organizerUserId)throw new HttpError(404,"Session not found or access is not permitted.");
  const [owner]=await reader.select({status:organizationsTable.subscriptionStatus}).from(organizationsTable).where(eq(organizationsTable.id,row.organizationId));
  if(a.kind==="worker"){
    if(owner?.status!=="demo-active")throw new HttpError(403,"The owner's demo subscription is paused.");
    const [creator]=await reader.select().from(membershipsTable).where(and(eq(membershipsTable.organizationId,row.organizationId),eq(membershipsTable.userId,row.organizerUserId)));
    if(!creator)throw new HttpError(403,"The organizer no longer has access.");
    return {canOrganize:true,unlocked:new Set<string>(),canReadAllRecords:true};
  }
  const ids=await eligibleOrganizationIds(reader);
  const allMemberships=await reader.select({id:membershipsTable.organizationId}).from(membershipsTable).where(eq(membershipsTable.userId,a.userId));
  const shared=await reader.select({id:workshopOrganizationsTable.organizationId}).from(workshopOrganizationsTable).where(eq(workshopOrganizationsTable.workshopId,row.id));
  if(!allMemberships.some(m=>m.id===row.organizationId||shared.some(s=>s.id===m.id)))throw new HttpError(404,"Session not found or access is not permitted.");
  if(owner?.status!=="demo-active")throw new HttpError(403,"The owner organization's demo subscription is paused. An organization administrator can activate the subscription stub.");
  if(!ids.some(id=>id===row.organizationId||shared.some(s=>s.id===id)))throw new HttpError(404,"Session not found or access is not permitted.");
  const canOrganize=a.userId===row.organizerUserId&&ids.includes(row.organizationId);
  const grants=canOrganize?[]:await reader.select({roomId:roomGrantsTable.roomId}).from(roomGrantsTable)
    .innerJoin(roomPasswordsTable,and(eq(roomPasswordsTable.workshopId,roomGrantsTable.workshopId),eq(roomPasswordsTable.roomId,roomGrantsTable.roomId),
      eq(roomPasswordsTable.version,roomGrantsTable.passwordVersion)))
    .where(and(eq(roomGrantsTable.workshopId,row.id),eq(roomGrantsTable.userId,a.userId),eq(roomGrantsTable.sessionHash,a.sessionHash),gt(roomGrantsTable.expiresAt,new Date())));
  const unlocked=new Set(grants.map(g=>g.roomId));
  const rooms=(row.document as {rooms?:{id:string}[]}).rooms||[];
  return {canOrganize,unlocked,canReadAllRecords:canOrganize||rooms.every(r=>unlocked.has(r.id))};
}
export async function authorizeWorkshop(row:WorkshopRow,reader:Reader=db){
  const access=await workshopAccess(row,reader),a=actor();
  if(a.kind==="user"){
    if(a.permission==="organize"&&!access.canOrganize)throw new HttpError(403,"Only the original organizer can manage or delete this session.");
    if(a.permission==="room"&&!access.canOrganize&&!access.unlocked.has(a.roomId||""))throw new HttpError(403,"Unlock this room with its password before accessing its records.");
  }
  return access;
}
export async function workshopForActor(w:Workshop,row:WorkshopRow,reader:Reader=db):Promise<Workshop>{
  const access=await workshopAccess(row,reader);
  const a=actor(),safe=structuredClone(w);
  delete safe.initialRoomPasswords;
  safe.organizerUserId=row.organizerUserId!;safe.canOrganize=a.kind==="user"&&access.canOrganize;safe.canReadAllRecords=access.canReadAllRecords;
  const participants=await reader.select({id:organizationsTable.id,name:organizationsTable.name}).from(workshopOrganizationsTable)
    .innerJoin(organizationsTable,eq(organizationsTable.id,workshopOrganizationsTable.organizationId)).where(eq(workshopOrganizationsTable.workshopId,row.id));
  safe.participantOrganizations=participants;
  safe.rooms=safe.rooms.map(room=>!access.canOrganize&&!access.unlocked.has(room.id)
    ?{id:room.id,name:room.name,submissions:[],notes:[],locked:true}
    :{...room,locked:false});
  if(!access.canReadAllRecords){
    delete safe.synthesis;delete safe.outputs;delete safe.lensScan;delete safe.curveballSuggestion;delete safe.demo;
    safe.interventions=safe.interventions?.filter(i=>i.roomIds.some(id=>access.unlocked.has(id))).map(i=>({
      ...i,roomIds:i.roomIds.filter(id=>access.unlocked.has(id)),
      evidence:i.evidence.filter(e=>access.unlocked.has(e.roomId)),reviewNote:undefined,reviewedSubmissionIds:undefined,
    }));
  }
  return safe;
}
