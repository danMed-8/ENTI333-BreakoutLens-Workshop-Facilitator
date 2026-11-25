import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { accountsTable } from "./accounts";

export const organizationsTable = pgTable("breakout_organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  summary: jsonb("summary"),
  subscriptionStatus:text("subscription_status",{enum:["demo-active","demo-paused","locked"]}).notNull().default("locked"),
  createdBy:text("created_by").references(()=>accountsTable.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertOrganizationSchema = createInsertSchema(organizationsTable).omit({createdAt:true});
export type OrganizationRecord = typeof organizationsTable.$inferSelect;
