/**
 * Check curated Experience Finder files before loading them.
 *
 *   npx tsx scripts/dev/opportunity-curated-check.ts [file.json ...]   (default: every file)
 *
 * For each file: schema problems, duplicate listings across all curated files, and for each
 * listing whether its evidence excerpt appears on the official page (cached copy from
 * opportunity-fetch.ts, else a polite fetch that respects robots.txt). Nothing is written to
 * the database.
 */
import { loadEnv } from "../lib/load-env";

loadEnv();
process.env.CRAWL_CACHE_DIR ||= ".data/crawl-cache";
process.env.CRAWL_CACHE_TTL_HOURS ||= "168";

const { readCuratedFiles, excerptCheck } = await import("@/ingest/opportunities/curated-load");
const { curatedDuplicates } = await import("@/lib/opportunities/curated");

const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const files = await readCuratedFiles(only.length ? only : undefined);
let bad = 0;
const all = [];
for (const f of files) {
  if (!f.data) {
    bad++;
    console.log(`✗ ${f.path}`);
    for (const p of f.problems) console.log(`    ${p}`);
    continue;
  }
  console.log(`· ${f.path}: ${f.data.sources.length} sources, ${f.data.listings.length} listings`);
  all.push(...f.data.listings);
  for (const l of f.data.listings) {
    const r = await excerptCheck(l);
    if (!r.ok) {
      bad++;
      console.log(`    ✗ ${l.organization} — ${l.title}: ${r.reason}`);
    }
  }
}
for (const d of curatedDuplicates(all)) {
  bad++;
  console.log(`✗ duplicate: ${d}`);
}
console.log(bad ? `${bad} problem(s)` : "All curated files pass.");
process.exit(bad ? 1 : 0);
