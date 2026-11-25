import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { organizationsTable } from "./organizations";
import { accountsTable } from "./accounts";

export const workshopsTable = pgTable("breakout_workshops", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  document: jsonb("document").notNull(),
  organizationId: text("organization_id").references(()=>organizationsTable.id,{onDelete:"set null"}),
  organizerUserId:text("organizer_user_id").references(()=>accountsTable.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertWorkshopSchema = createInsertSchema(workshopsTable);
export type WorkshopRecord = typeof workshopsTable.$inferSelect;
