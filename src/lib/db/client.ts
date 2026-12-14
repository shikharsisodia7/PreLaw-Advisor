import { drizzle, type NodePgDatabase, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "@/db/schema";
import { withExplicitSslMode } from "./ssl";

export type Database = NodePgDatabase<typeof schema>;
/** The database or a transaction on it: both share this query API. */
export type Queryable = PgDatabase<NodePgQueryResultHKT, typeof schema>;

declare global {
  var __prelawPool: pg.Pool | undefined;
}

function createPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
  return new pg.Pool({
    connectionString: withExplicitSslMode(connectionString),
    max: Number(process.env.DATABASE_POOL_MAX || (process.env.VERCEL ? 3 : 10)),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
    ssl:
      isLocal || /sslmode=disable/.test(connectionString)
        ? undefined
        : { rejectUnauthorized: true },
  });
}

/** Shared pool (reused across hot reloads and warm serverless invocations). */
export function getPool(): pg.Pool {
  if (!globalThis.__prelawPool) globalThis.__prelawPool = createPool();
  return globalThis.__prelawPool;
}

let _db: Database | undefined;

/**
 * Owner-privileged database handle. Use ONLY for public reference data, ingestion and
 * admin code that has already passed an authorization check. Private applicant data must
 * go through `withUserScope` so row-level security applies.
 */
export function getDb(): Database {
  if (!_db) _db = drizzle(getPool(), { schema });
  return _db;
}
