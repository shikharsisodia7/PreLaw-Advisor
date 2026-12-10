/**
 * Record world law schools' admissions facts from a reading digest.
 *
 *   npx tsx scripts/admin/world-record.ts <digest-dir> <findings.json> --reviewer "Name (role)" [--dry-run]
 *
 * findings.json: { "Q123": [["entry_qualification", "Secondary school certificate", "P2.4"], ...] }
 *
 * Each fact cites the sentence that states it. The script refuses a fact when the sentence does
 * not exist, when the value is long, or when the value contains a number, percentage or test
 * score that the cited sentence does not print. The quoted sentence is stored as evidence.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";

loadEnv();

const args = process.argv.slice(2);
const [dir, file] = args;
const reviewerIdx = args.indexOf("--reviewer");
const reviewer = reviewerIdx >= 0 ? args[reviewerIdx + 1] : undefined;
const dryRun = args.includes("--dry-run");
if (!dir || !file || !reviewer) {
  console.error(
    'Usage: npx tsx scripts/admin/world-record.ts <digest-dir> <findings.json> --reviewer "Name (role)"',
  );
  process.exit(2);
}

type Index = Record<
  string,
  {
    name: string;
    country: string;
    pages: { n: number; url: string; retrievedAt: string; sentences: string[] }[];
  }
>;

type PlanStep = {
  qid: string;
  key: string;
  value: string;
  evidence: string;
  url: string;
  retrievedAt: string;
};

/** Check one fact against its cited sentence: a known key, a real sentence, every figure printed. */
function checkFact(
  qid: string,
  pages: Index[string]["pages"],
  [key, value, ref]: [string, string, string],
  keys: readonly string[],
): { problem: string } | { step: PlanStep } {
  const m = /^P(\d+)\.(\d+)$/.exec(ref);
  const page = m ? pages.find((p) => p.n === Number(m[1])) : undefined;
  const sentence = m && page ? page.sentences[Number(m[2]) - 1] : undefined;
  if (!keys.includes(key)) return { problem: `${qid}: fact ${key}` };
  if (!sentence || !page) return { problem: `${qid}: unknown sentence ${ref}` };
  if (value.length > 240 || value.length < 3) return { problem: `${qid}: ${key} value length` };
  // Every figure in the value must be printed in the cited sentence.
  const printed = sentence.replaceAll(",", "");
  const missing = (value.replaceAll(",", "").match(/\d+(?:\.\d+)?/g) ?? []).filter(
    (n) => !printed.includes(n),
  );
  if (missing.length)
    return { problem: `${qid}: ${key} value has ${missing.join(", ")} not printed in ${ref}` };
  return {
    step: { qid, key, value, evidence: sentence, url: page.url, retrievedAt: page.retrievedAt },
  };
}

async function main() {
  const { getDb, getPool } = await import("@/lib/db/client");
  const { sql } = await import("drizzle-orm");
  const { WORLD_FACT_KEYS } = await import("@/db/schema");
  const index = JSON.parse(fs.readFileSync(path.join(dir!, "digest.index.json"), "utf8")) as Index;
  const findings = JSON.parse(fs.readFileSync(file!, "utf8")) as Record<
    string,
    [string, string, string][]
  >;
  const db = getDb();

  const problems: string[] = [];
  const plan: PlanStep[] = [];
  for (const [qid, facts] of Object.entries(findings)) {
    if (!index[qid]) {
      problems.push(`${qid}: not in the digest`);
      continue;
    }
    for (const fact of facts) {
      const checked = checkFact(qid, index[qid]!.pages, fact, WORLD_FACT_KEYS);
      if ("problem" in checked) problems.push(checked.problem);
      else plan.push(checked.step);
    }
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  if (dryRun) {
    console.info(
      `${plan.length} facts for ${Object.keys(findings).length} schools validated. Nothing written.`,
    );
    await getPool().end();
    return;
  }
  let written = 0;
  for (const f of plan) {
    const r = await db.execute(sql`
      insert into world_school_facts (world_school_id, fact_key, value, evidence, source_url, retrieved_at, reviewed_by)
      select w.id, ${f.key}, ${f.value}, ${f.evidence}, ${f.url}, ${f.retrievedAt}::timestamptz, ${reviewer}
      from world_law_schools w where w.wikidata_id = ${f.qid}
      on conflict (world_school_id, fact_key) do update set
        value = excluded.value, evidence = excluded.evidence, source_url = excluded.source_url,
        retrieved_at = excluded.retrieved_at, reviewed_by = excluded.reviewed_by, reviewed_at = now()`);
    written += r.rowCount ?? 0;
  }
  console.info(
    JSON.stringify({ schools: Object.keys(findings).length, facts: plan.length, written }),
  );
  await getPool().end();
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
