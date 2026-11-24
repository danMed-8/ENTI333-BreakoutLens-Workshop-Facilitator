import { randomBytes, randomUUID } from "node:crypto";
import { db, workshopsTable, organizationsTable } from "@workspace/db";
import { eq, desc, and, isNull, sql, count } from "drizzle-orm";
import { GetWorkshopResponse, CreateWorkshopBody } from "@workspace/api-zod";
import type { z } from "zod/v4";
import { HttpError } from "./http-error";
import { lockKnowledge } from "./knowledge-lock";
import { analysisFingerprint } from "./evidence";
import { roomCoachFingerprint, scheduleCoachChecks } from "./coach-state";
export { HttpError } from "./http-error";

export type Workshop = z.infer<typeof GetWorkshopResponse>;
export type Room = Workshop["rooms"][number];
export type Synthesis = NonNullable<Workshop["synthesis"]>;
export type Note = Room["notes"][number];
export type CurveballSuggestion = NonNullable<Workshop["curveballSuggestion"]>;
export const now = () => new Date().toISOString();
export function markReportStale(w:Workshop){
  if(w.synthesis)w.synthesis.stale=true;
  for(const output of w.outputs||[])output.stale=true;
}
export function readWorkshop(document:unknown,organizationId:string|null):Workshop{
  const w=GetWorkshopResponse.parse(document);
  w.organizationId=organizationId;w.tags??=[];w.status??="active";
  const fingerprint=analysisFingerprint(w);
  for(const output of w.outputs||[])output.stale ||=output.fingerprint!==fingerprint;
  for(const room of w.rooms)if(room.coach?.nudge)room.coach.nudge.stale=room.coach.nudge.fingerprint!==roomCoachFingerprint(w,room);
  return w;
}
export const stages = ["1. Diverge & Ideate", "2. Challenge Assumptions", "3. Risks, Gaps & Next Steps"];
export async function listWorkshops() {
  const rows = await db.select().from(workshopsTable).orderBy(desc(workshopsTable.createdAt));
  return rows.map(r => readWorkshop(r.document,r.organizationId));
}
export async function getWorkshop(code: string) {
  const [row] = await db.select().from(workshopsTable).where(eq(workshopsTable.code, code.trim().toUpperCase()));
  if (!row) throw new HttpError(404, "Workshop not found. Check your join code.");
  return readWorkshop(row.document,row.organizationId);
}
export async function saveNewWorkshop(input: z.infer<typeof CreateWorkshopBody>, sample?: (w: Workshop) => void) {
  const document: Workshop = {
    id: randomUUID(), code: randomBytes(4).toString("hex").slice(0, 6).toUpperCase(),
    title: input.title.trim(), topic: input.topic.trim(), persona: input.persona.trim(),
    stages: input.stages.map(s => s.trim()), currentStage: 0,
    rooms: Array.from({ length: input.roomCount }, (_, i) => ({id: String(i + 1), name: `Room ${i + 1}`, submissions: [], notes: []})),
    curveballs: [], createdAt: now(), updatedAt: now(),
    playbook:input.playbook || "open-workshop",context:input.context?.trim() || "",
    successCriteria:input.successCriteria?.trim() || "",interventions:[],
    reportFormat:input.reportFormat||"auto",
    organizationId:input.organizationId||null,tags:[...new Set(input.tags?.map(t=>t.trim()).filter(Boolean)||[])],status:input.status||"active",
  };
  sample?.(document);
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    if(document.organizationId){
      const [org]=await tx.select({id:organizationsTable.id}).from(organizationsTable).where(eq(organizationsTable.id,document.organizationId));
      if(!org)throw new HttpError(400,"Choose an existing organization.");
    }
    await tx.insert(workshopsTable).values({id:document.id,code:document.code,document,organizationId:document.organizationId});
  });
  return document;
}
// Lock each workshop for the short write, never while waiting for an AI call.
export async function mutateWorkshop(code: string, update: (w: Workshop) => void) {
  return db.transaction(async tx => {
    await lockKnowledge(tx);
    const [row] = await tx.select().from(workshopsTable).where(eq(workshopsTable.code, code.trim().toUpperCase())).for("update");
    if (!row) throw new HttpError(404, "Workshop not found.");
    const document = readWorkshop(row.document,row.organizationId);
    const before=analysisFingerprint(document);
    update(document);
    const organizationId=document.organizationId||null;
    if(organizationId!==row.organizationId){
      if(organizationId){
        const [org]=await tx.select({id:organizationsTable.id}).from(organizationsTable).where(eq(organizationsTable.id,organizationId));
        if(!org)throw new HttpError(400,"Choose an existing organization.");
      }
      // Old organization output must no longer expose reassigned content.
      if(row.organizationId)await tx.update(organizationsTable).set({summary:null}).where(eq(organizationsTable.id,row.organizationId));
    }
    if(before!==analysisFingerprint(document))markReportStale(document);
    scheduleCoachChecks(document);
    document.updatedAt = now();
    const validated=GetWorkshopResponse.parse(document);
    await tx.update(workshopsTable).set({document:validated,organizationId}).where(eq(workshopsTable.id, row.id));
    return validated;
  });
}
export async function deleteWorkshop(code:string,confirmCode:string){
  if(confirmCode.trim().toUpperCase()!==code.trim().toUpperCase())throw new HttpError(400,"Confirm the session code before deleting this workshop.");
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [row]=await tx.select().from(workshopsTable).where(eq(workshopsTable.code,code.trim().toUpperCase())).for("update");
    if(!row)throw new HttpError(404,"Workshop not found. It may already have been deleted.");
    if(row.organizationId)await tx.update(organizationsTable).set({summary:null}).where(eq(organizationsTable.id,row.organizationId));
    await tx.delete(workshopsTable).where(eq(workshopsTable.id,row.id));
  });
}
export async function browseLibrary(input:{organizationId?:string;q?:string;tag?:string;status?:string;page?:number;pageSize?:number}){
  const filters=[];
  if(input.organizationId==="unassigned")filters.push(isNull(workshopsTable.organizationId));
  else if(input.organizationId)filters.push(eq(workshopsTable.organizationId,input.organizationId));
  if(input.status)filters.push(sql`coalesce(${workshopsTable.document}->>'status','active')=${input.status}`);
  if(input.tag?.trim())filters.push(sql`exists(select 1 from jsonb_array_elements_text(coalesce(${workshopsTable.document}->'tags','[]'::jsonb)) as t(tag) where lower(t.tag)=lower(${input.tag.trim()}))`);
  if(input.q?.trim()){
    const pattern=`%${input.q.trim().replace(/[\\%_]/g,"\\$&")}%`;
    filters.push(sql`concat_ws(' ',${workshopsTable.document}->>'title',${workshopsTable.document}->>'topic',${workshopsTable.document}->>'tags',${workshopsTable.document}->>'rooms') ilike ${pattern}`);
  }
  const where=and(...filters),page=input.page||1,pageSize=input.pageSize||12;
  const [rows,[total]]=await Promise.all([
    db.select().from(workshopsTable).where(where).orderBy(desc(workshopsTable.createdAt),desc(workshopsTable.id)).limit(pageSize).offset((page-1)*pageSize),
    db.select({value:count()}).from(workshopsTable).where(where),
  ]);
  return {items:rows.map(r=>readWorkshop(r.document,r.organizationId)),total:total.value,page,pageSize};
}
export function findRoom(w: Workshop, id: string): Room {
  const room = w.rooms.find(r => r.id === id);
  if (!room) throw new HttpError(404, "Breakout room not found.");
  return room;
}
