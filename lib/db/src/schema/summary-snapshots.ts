import { pgTable, text, jsonb, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { organizationsTable } from "./organizations";

// Scope hashes include the user, login and current room grants. No raw session credentials.
export const summarySnapshotsTable = pgTable("breakout_summary_snapshots", {
  organizationId: text("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "cascade" }),
  scopeKey: text("scope_key").notNull(),
  summary: jsonb("summary").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.organizationId, t.scopeKey] })]);
export const insertSummarySnapshotSchema = createInsertSchema(summarySnapshotsTable);
export type SummarySnapshot = typeof summarySnapshotsTable.$inferSelect;
