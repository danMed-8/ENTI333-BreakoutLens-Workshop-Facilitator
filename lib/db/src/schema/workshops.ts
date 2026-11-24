import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { organizationsTable } from "./organizations";

export const workshopsTable = pgTable("breakout_workshops", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  document: jsonb("document").notNull(),
  organizationId: text("organization_id").references(()=>organizationsTable.id,{onDelete:"set null"}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertWorkshopSchema = createInsertSchema(workshopsTable);
export type WorkshopRecord = typeof workshopsTable.$inferSelect;
