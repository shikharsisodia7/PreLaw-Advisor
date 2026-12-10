/**
 * Export pending admissions candidates (requirements, deadlines, essays, recommendations and
 * test policies) as a numbered listing with the evidence sentence and source page for each.
 *
 *   npx tsx scripts/admin/review-export-admissions.ts <out-dir>
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";

loadEnv();

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: npx tsx scripts/admin/review-export-admissions.ts <out-dir>");
  process.exit(2);
}

const { getDb, getPool } = await import("@/lib/db/client");
const { sql } = await import("drizzle-orm");

type Row = {
  id: string;
  slug: string;
  t: string;
  f: string;
  k: Record<string, string | null>;
  o: unknown;
  v: unknown;
  e: string | null;
  url: string | null;
};

const rows = (
  await getDb().execute<Row>(sql`
    select c.id, s.slug, c.entity_table t, c.field f, c.entity_key k, c.old_value o,
      c.new_value v, c.evidence_excerpt e, sn.url
    from candidate_changes c
    join law_schools s on s.id = c.law_school_id
    left join source_snapshots sn on sn.id = c.snapshot_id
    where c.status = 'pending'
      and c.entity_table in ('admissions_requirements','application_deadlines','essay_prompts',
        'recommendation_requirements','test_policies')
    order by c.entity_table, s.slug, c.field`)
).rows;

const SHORT: Record<string, string> = {
  admissions_requirements: "REQ",
  application_deadlines: "DL",
  essay_prompts: "ESS",
  recommendation_requirements: "REC",
  test_policies: "TEST",
};

const index: { n: number; id: string }[] = [];
const lines = rows.map((r, i) => {
  const n = i + 1;
  index.push({ n, id: r.id });
  let value: string;
  if (r.f === "__record__") {
    const v = { ...(r.v as Record<string, unknown>) };
    for (const key of Object.keys(v))
      if (v[key] === null || key === "sourceUrl" || key === "applicationUrl") delete v[key];
    value = JSON.stringify({
      ...(r.k.kind ? { kind: r.k.kind } : {}),
      ...(r.k.label ? { label: r.k.label } : {}),
      ...(r.k.test ? { test: r.k.test } : {}),
      ...(r.k.title ? { title: r.k.title } : {}),
      ...v,
    });
  } else value = `${r.f}: ${JSON.stringify(r.o)} -> ${JSON.stringify(r.v)}`;
  const evidence = (r.e ?? "").replace(/\s+/g, " ").slice(0, 330);
  const url = (r.url ?? "").replace(/^https?:\/\//, "").slice(0, 90);
  return `${n}|${SHORT[r.t]}|${r.slug.slice(0, 40)}|${value.slice(0, 260)}|EV: ${evidence}|${url}`;
});

fs.mkdirSync(outDir, { recursive: true }); // NOSONAR: local CLI; the path is the operator's own argument
fs.writeFileSync(path.join(outDir, "admissions.txt"), lines.join("\n") + "\n"); // NOSONAR: local CLI; the path is the operator's own argument
fs.writeFileSync(path.join(outDir, "admissions.index.json"), JSON.stringify(index)); // NOSONAR: local CLI; the path is the operator's own argument
console.log(`${rows.length} admissions candidates to review`);
await getPool().end();
