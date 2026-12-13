/**
 * Read one scholarship provider page the way the scholarship reverify job reads it.
 *
 *   npx tsx scripts/dev/scholarship-page.ts <url> [--out file.txt] [--check "excerpt" ...]
 *
 * Fetches with the project's polite client (robots.txt respected, crawler User-Agent), prints
 * the HTTP result and the page's visible text (or writes it to --out), and reports whether each
 * --check excerpt appears on the page. Nothing is written to the database.
 */
import fs from "node:fs/promises";
import { politeFetch } from "@/ingest/http";
import { bodyText, excerptFound } from "@/ingest/scholarships/page-text";

async function main() {
  const argv = process.argv.slice(2);
  const url = argv.find((a) => !a.startsWith("--"));
  if (!url) throw new Error("usage: scholarship-page.ts <url> [--out file] [--check text]");
  const checks: string[] = [];
  let out: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--check" && argv[i + 1]) checks.push(argv[++i]!);
    else if (argv[i] === "--out" && argv[i + 1]) out = argv[++i]!;
  }
  const res = await politeFetch(url, { respectRobots: true, retries: 1, timeoutMs: 30_000 });
  if (!res.ok) {
    console.log(`FETCH FAILED ${res.code} status=${res.status ?? "-"} ${res.message}`);
    process.exitCode = 3;
    return;
  }
  const text = await bodyText(res.contentType, res.body);
  console.log(`OK status=${res.status} final=${res.finalUrl} type=${res.contentType}`);
  console.log(`retrieved=${res.retrievedAt.toISOString()} chars=${text.length}`);
  for (const c of checks) console.log(`${excerptFound(text, c) ? "FOUND  " : "MISSING"} ${c}`);
  if (out) {
    await fs.writeFile(out, text);
    console.log(`text written to ${out}`);
  } else if (!checks.length) console.log(`\n${text}`);
}

await main();
