import pg from "pg";
import { loadEnv } from "../../scripts/lib/load-env";

/**
 * Sign-up is rate limited per IP (10/hour) exactly as in production, so repeated local E2E
 * runs from 127.0.0.1 would lock themselves out. Against the local database only, clear the
 * auth rate-limit counters before the suite. Deployed targets (E2E_BASE_URL) are untouched.
 */
export default async function globalSetup() {
  if (process.env.E2E_BASE_URL) return;
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url || !/localhost|127\.0\.0\.1/.test(url)) return;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(
      "DELETE FROM rate_limits WHERE key LIKE 'auth:%' OR key LIKE 'issue-report:%'",
    );
  } finally {
    await client.end();
  }
}
