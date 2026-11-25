import { pgTable,text,timestamp,integer,primaryKey,check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizationsTable } from "./organizations";
import { workshopsTable } from "./workshops";
import { accountsTable } from "./accounts";
export const membershipsTable=pgTable("breakout_memberships",{
  organizationId:text("organization_id").notNull().references(()=>organizationsTable.id,{onDelete:"cascade"}),
  userId:text("user_id").notNull().references(()=>accountsTable.userId,{onDelete:"cascade"}),
  role:text("role",{enum:["admin","member"]}).notNull().default("member"),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.organizationId,t.userId]}),check("breakout_member_role",sql`${t.role} in ('admin','member')`)]);
export const workshopOrganizationsTable=pgTable("breakout_workshop_organizations",{
  workshopId:text("workshop_id").notNull().references(()=>workshopsTable.id,{onDelete:"cascade"}),
  organizationId:text("organization_id").notNull().references(()=>organizationsTable.id,{onDelete:"cascade"}),
},t=>[primaryKey({columns:[t.workshopId,t.organizationId]})]);
export const roomPasswordsTable=pgTable("breakout_room_passwords",{
  workshopId:text("workshop_id").notNull().references(()=>workshopsTable.id,{onDelete:"cascade"}),
  roomId:text("room_id").notNull(),passwordHash:text("password_hash").notNull(),version:integer("version").notNull().default(1),
},t=>[primaryKey({columns:[t.workshopId,t.roomId]})]);
export const roomGrantsTable=pgTable("breakout_room_grants",{
  workshopId:text("workshop_id").notNull().references(()=>workshopsTable.id,{onDelete:"cascade"}),roomId:text("room_id").notNull(),
  userId:text("user_id").notNull().references(()=>accountsTable.userId,{onDelete:"cascade"}),
  sessionHash:text("session_hash").notNull(),passwordVersion:integer("password_version").notNull(),
  expiresAt:timestamp("expires_at",{withTimezone:true}).notNull(),
},t=>[primaryKey({columns:[t.workshopId,t.roomId,t.userId,t.sessionHash]})]);
export const invitationsTable=pgTable("breakout_access_invitations",{
  tokenHash:text("token_hash").primaryKey(),kind:text("kind",{enum:["org-member","workshop-org"]}).notNull(),
  organizationId:text("organization_id").references(()=>organizationsTable.id,{onDelete:"cascade"}),
  workshopId:text("workshop_id").references(()=>workshopsTable.id,{onDelete:"cascade"}),
  email:text("email"),createdBy:text("created_by").notNull().references(()=>accountsTable.userId),
  expiresAt:timestamp("expires_at",{withTimezone:true}).notNull(),acceptedAt:timestamp("accepted_at",{withTimezone:true}),
},t=>[check("breakout_invitation_kind",sql`(${t.kind}='org-member' and ${t.organizationId} is not null and ${t.email} is not null) or (${t.kind}='workshop-org' and ${t.workshopId} is not null)`)]);
export const passwordAttemptsTable=pgTable("breakout_password_attempts",{
  key:text("key").primaryKey(),windowStart:timestamp("window_start",{withTimezone:true}).notNull(),attempts:integer("attempts").notNull(),
});
