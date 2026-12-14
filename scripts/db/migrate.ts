import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { withExplicitSslMode } from "../../src/lib/db/ssl";
import { loadEnv } from "../lib/load-env";

loadEnv();

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString: withExplicitSslMode(url), max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    const host = new URL(url).host;
    console.log(`Migrations applied to ${host}`);
  } finally {
    await pool.end();
  }
}

try {
  await main();
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
}
