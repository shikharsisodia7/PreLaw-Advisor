import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/**
 * Prepares an isolated test database: drops and recreates the public schema, then applies
 * every migration (including the RLS policies). Never point TEST_DATABASE_URL at a real
 * database.
 */
export default async function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? "postgres://prelaw:prelaw@localhost:55432/prelaw_test";
  if (!/test/i.test(new URL(url).pathname))
    throw new Error("TEST_DATABASE_URL must name a database containing 'test'");
  const admin = new pg.Client({ connectionString: url.replace(/\/[^/]+$/, "/postgres") });
  await admin.connect();
  const dbName = new URL(url).pathname.slice(1);
  const exists = await admin.query("select 1 from pg_database where datname = $1", [dbName]);
  if (!exists.rowCount) await admin.query(`create database "${dbName.replace(/"/g, "")}"`);
  await admin.end();
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  await pool.query(
    "drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;",
  );
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  await pool.end();
}
