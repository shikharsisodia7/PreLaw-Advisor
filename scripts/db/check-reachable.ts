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
 */
loadEnv();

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
    await client.query("select 1");
    output(true);
    console.log("Database reachable.");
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
