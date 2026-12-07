import pg from "pg";
import type { FullConfig } from "@playwright/test";
import { loadEnv } from "../../scripts/lib/load-env";
import { PASSWORD, uniqueEmail } from "./helpers";

/**
 * Sign-up is rate limited per IP (10/hour) exactly as in production, so repeated local E2E
 * runs from 127.0.0.1 would lock themselves out. Against the local database only, clear the
 * auth rate-limit counters before the suite. Deployed targets (E2E_BASE_URL) are untouched.
 *
 * It also creates one shared account through the real sign-up API, for tests that only need
 * "a signed-in student" (`signInShared`), so the suite stays under the production sign-up
 * limit instead of loosening it.
 */
export default async function globalSetup(config: FullConfig) {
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
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) return;
  const email = uniqueEmail("shared");
  const res = await fetch(`${baseURL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseURL },
    body: JSON.stringify({ name: "E2E shared", email, password: PASSWORD }),
  });
  if (res.ok) process.env.E2E_SHARED_EMAIL = email;
  else console.warn(`Shared E2E account not created (${res.status}); tests will sign up.`);
}
