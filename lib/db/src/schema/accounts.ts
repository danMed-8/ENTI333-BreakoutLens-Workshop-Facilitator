import { pgTable,text,timestamp } from "drizzle-orm/pg-core";
export const accountsTable=pgTable("breakout_accounts",{
  userId:text("user_id").primaryKey(),email:text("email").notNull(),name:text("name").notNull().default(""),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
});
