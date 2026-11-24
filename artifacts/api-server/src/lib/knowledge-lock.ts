import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

export type KnowledgeTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
// Serialize only short knowledge writes; never hold this during an AI request.
export async function lockKnowledge(tx:KnowledgeTransaction){
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('breakoutlens-knowledge'))`);
}
