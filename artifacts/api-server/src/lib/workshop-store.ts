import { randomBytes, randomUUID } from "node:crypto";
import { db, workshopsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { GetWorkshopResponse, CreateWorkshopBody } from "@workspace/api-zod";
import type { z } from "zod/v4";
import { HttpError } from "./http-error";
export { HttpError } from "./http-error";

export type Workshop = z.infer<typeof GetWorkshopResponse>;
export type Room = Workshop["rooms"][number];
export type Synthesis = NonNullable<Workshop["synthesis"]>;
export type Note = Room["notes"][number];
export type CurveballSuggestion = NonNullable<Workshop["curveballSuggestion"]>;
export const now = () => new Date().toISOString();
export function markReportStale(w:Workshop){if(w.synthesis)w.synthesis.stale=true;}
export const stages = ["1. Diverge & Ideate", "2. Challenge Assumptions", "3. Risks, Gaps & Next Steps"];
export async function listWorkshops() {
  const rows = await db.select().from(workshopsTable).orderBy(desc(workshopsTable.createdAt)).limit(50);
  return rows.map(r => GetWorkshopResponse.parse(r.document));
}
export async function getWorkshop(code: string) {
  const [row] = await db.select().from(workshopsTable).where(eq(workshopsTable.code, code.trim().toUpperCase()));
  if (!row) throw new HttpError(404, "Workshop not found. Check your join code.");
  return GetWorkshopResponse.parse(row.document);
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
  };
  sample?.(document);
  await db.insert(workshopsTable).values({id: document.id, code: document.code, document});
  return document;
}
// Lock each workshop for the short write, never while waiting for an AI call.
export async function mutateWorkshop(code: string, update: (w: Workshop) => void) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(workshopsTable).where(eq(workshopsTable.code, code.trim().toUpperCase())).for("update");
    if (!row) throw new HttpError(404, "Workshop not found.");
    const document = GetWorkshopResponse.parse(row.document);
    update(document);
    document.updatedAt = now();
    await tx.update(workshopsTable).set({document}).where(eq(workshopsTable.id, row.id));
    return document;
  });
}
export function findRoom(w: Workshop, id: string): Room {
  const room = w.rooms.find(r => r.id === id);
  if (!room) throw new HttpError(404, "Breakout room not found.");
  return room;
}
