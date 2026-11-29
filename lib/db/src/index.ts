import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis:10000 });
// An idle socket failure must not terminate the server. Requests still fail explicitly.
pool.on("error",()=>console.error("An idle database connection failed; the pool will reconnect."));
export const db = drizzle(pool, { schema });

export * from "./schema";
