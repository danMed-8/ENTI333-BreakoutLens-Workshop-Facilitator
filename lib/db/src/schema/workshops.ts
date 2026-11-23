import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const workshopsTable = pgTable("breakout_workshops", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  document: jsonb("document").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertWorkshopSchema = createInsertSchema(workshopsTable);
export type WorkshopRecord = typeof workshopsTable.$inferSelect;
