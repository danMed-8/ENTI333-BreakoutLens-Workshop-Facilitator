import { randomBytes,scrypt as derive,timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db,workshopsTable,roomPasswordsTable,roomGrantsTable,passwordAttemptsTable } from "@workspace/db";
import { eq,and,sql } from "drizzle-orm";
import { userActor,tokenHash } from "./access-context";
import { authorizeWorkshop } from "./access-policy";
import { lockKnowledge } from "./knowledge-lock";
import { HttpError } from "./http-error";

const scrypt=promisify(derive);
export async function hashRoomPassword(password:string){
  const salt=randomBytes(16).toString("hex");
  const hash=await scrypt(password,salt,64) as Buffer;
  return `scrypt$${salt}$${hash.toString("hex")}`;
}
export async function verifyRoomPassword(password:string,stored:string){
  const [scheme,salt,value]=stored.split("$");
  if(scheme!=="scrypt"||!/^[a-f0-9]{32}$/.test(salt||"")||!/^[a-f0-9]{128}$/.test(value||""))return false;
  const expected=Buffer.from(value,"hex"),actual=await scrypt(password,salt,64) as Buffer;
  return timingSafeEqual(expected,actual);
}
export async function unlockRoom(code:string,roomId:string,password:string){
  const a=userActor();
  const [row]=await db.select().from(workshopsTable).where(eq(workshopsTable.code,code.toUpperCase()));
  if(!row)throw new HttpError(404,"Session not found or access is not permitted.");
  await authorizeWorkshop(row);
  const key=tokenHash(`${a.userId}:${row.id}:${roomId}`);
  const [attempt]=await db.insert(passwordAttemptsTable).values({key,windowStart:new Date(),attempts:1}).onConflictDoUpdate({
    target:passwordAttemptsTable.key,set:{
      attempts:sql`case when ${passwordAttemptsTable.windowStart}<now()-interval '1 minute' then 1 else ${passwordAttemptsTable.attempts}+1 end`,
      windowStart:sql`case when ${passwordAttemptsTable.windowStart}<now()-interval '1 minute' then now() else ${passwordAttemptsTable.windowStart} end`,
    },
  }).returning({count:passwordAttemptsTable.attempts});
  if(attempt.count>5)throw new HttpError(429,"Too many password attempts. Wait one minute before trying again.");
  const [credential]=await db.select().from(roomPasswordsTable).where(and(eq(roomPasswordsTable.workshopId,row.id),eq(roomPasswordsTable.roomId,roomId)));
  if(!credential||!await verifyRoomPassword(password,credential.passwordHash))throw new HttpError(403,"Incorrect room password.");
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [current]=await tx.select().from(workshopsTable).where(eq(workshopsTable.id,row.id));
    if(!current)throw new HttpError(404,"Session not found.");
    await authorizeWorkshop(current,tx);
    const [latest]=await tx.select().from(roomPasswordsTable).where(and(eq(roomPasswordsTable.workshopId,row.id),eq(roomPasswordsTable.roomId,roomId)));
    if(latest?.version!==credential.version)throw new HttpError(409,"The organizer changed this room password. Enter the new password.");
    const grant={workshopId:row.id,roomId,userId:a.userId,sessionHash:a.sessionHash,passwordVersion:credential.version,expiresAt:new Date(Date.now()+8*3600000)};
    await tx.insert(roomGrantsTable).values(grant).onConflictDoUpdate({target:[roomGrantsTable.workshopId,roomGrantsTable.roomId,roomGrantsTable.userId,roomGrantsTable.sessionHash],set:{passwordVersion:grant.passwordVersion,expiresAt:grant.expiresAt}});
  });
}
export async function changeRoomPassword(code:string,roomId:string,password:string){
  const passwordHash=await hashRoomPassword(password);
  await db.transaction(async tx=>{
    await lockKnowledge(tx);
    const [row]=await tx.select().from(workshopsTable).where(eq(workshopsTable.code,code.toUpperCase())).for("update");
    if(!row)throw new HttpError(404,"Session not found.");
    const access=await authorizeWorkshop(row,tx);
    if(!access.canOrganize)throw new HttpError(403,"Only the original organizer may change room passwords.");
    if(!(row.document as {rooms:{id:string}[]}).rooms.some(r=>r.id===roomId))throw new HttpError(404,"Room not found.");
    await tx.insert(roomPasswordsTable).values({workshopId:row.id,roomId,passwordHash,version:1}).onConflictDoUpdate({
      target:[roomPasswordsTable.workshopId,roomPasswordsTable.roomId],set:{passwordHash,version:sql`${roomPasswordsTable.version}+1`},
    });
    await tx.delete(roomGrantsTable).where(and(eq(roomGrantsTable.workshopId,row.id),eq(roomGrantsTable.roomId,roomId)));
  });
}
