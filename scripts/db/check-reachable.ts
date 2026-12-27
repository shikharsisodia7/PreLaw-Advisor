import fs from "node:fs";
import pg from "pg";
import { isQuotaExceeded } from "../../src/lib/db/quota";
import { withExplicitSslMode } from "../../src/lib/db/ssl";
import { loadEnv } from "../lib/load-env";

/**
 * Used by the scheduled data workflows before they touch the database. Writes `reachable=true` or
 * `reachable=false` to $GITHUB_OUTPUT. A database stopped by its provider's quota is not an error
 * the workflow can fix, so it ends with a warning instead of a failure; it starts again on its own
 * when the billing period resets. Any other connection error still fails the run.
 *
 * It also stops the jobs before they fill the database: the free plan blocks a database that
 * grows past its storage allowance (`DB_STORAGE_LIMIT_MB`, 512 by default). At 90% of it the
 * check reports `reachable=false` with a warning, so the site keeps working and nothing is lost;
 * the jobs resume once space is freed or the allowance is raised.
 */
loadEnv();

const STORAGE_LIMIT_MB = Number(process.env.DB_STORAGE_LIMIT_MB || 512);
const STORAGE_STOP_SHARE = 0.9;

function output(reachable: boolean) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) fs.appendFileSync(file, `reachable=${reachable}\n`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = new pg.Client({ connectionString: withExplicitSslMode(url) });
  try {
    await client.connect();
    const { rows } = await client.query<{ bytes: string }>(
      "select pg_database_size(current_database())::text as bytes",
    );
    const usedMb = Number(rows[0]!.bytes) / (1024 * 1024);
    if (usedMb >= STORAGE_LIMIT_MB * STORAGE_STOP_SHARE) {
      output(false);
      console.log(
        `::warning::The database holds ${usedMb.toFixed(0)} MB of its ${STORAGE_LIMIT_MB} MB ` +
          "storage allowance. Nothing was run, so the jobs cannot push it over the limit.",
      );
      return;
    }
    output(true);
    console.log(`Database reachable (${usedMb.toFixed(0)} of ${STORAGE_LIMIT_MB} MB used).`);
  } finally {
    await client.end().catch(() => {});
  }
}

try {
  await main();
} catch (err) {
  if (isQuotaExceeded(err)) {
    output(false);
    console.log(
      "::warning::The database is stopped because its plan's monthly quota is used up. " +
        "Nothing was run; it starts again when the billing period resets.",
    );
  } else {
    console.error("Database check failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
