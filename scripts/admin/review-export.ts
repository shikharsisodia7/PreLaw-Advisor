/**
 * Export the pending review queue for one record type as a compact, numbered listing a
 * reviewer can read quickly, together with the index that maps each number to a candidate.
 *
 *   npx tsx scripts/admin/review-export.ts <entity_table> <out-dir>
 *
 * Exact duplicates within a school (the same name apart from case, punctuation and "&"/"and")
 * are listed separately in duplicates.json so that one of each is reviewed and the rest are
 * rejected as duplicates. Nothing is decided here: decisions are applied with
 * `npm run admin:review -- apply`.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";

loadEnv();

const [table, outDir] = process.argv.slice(2);
if (!table || !outDir) {
  console.error("Usage: npx tsx scripts/admin/review-export.ts <entity_table> <out-dir>");
  process.exit(2);
}

const { getDb, getPool } = await import("@/lib/db/client");
const { sql } = await import("drizzle-orm");

type Row = {
  id: string;
  slug: string;
  key: Record<string, string>;
  value: Record<string, unknown>;
  evidence: string | null;
  confidence: number | null;
};

const rows = (
  await getDb().execute<Row>(sql`
    select c.id, s.slug, c.entity_key as key, c.new_value as value, c.evidence_excerpt as evidence,
      c.confidence
    from candidate_changes c join law_schools s on s.id = c.law_school_id
    where c.status = 'pending' and c.entity_table = ${table} and c.field = '__record__'
    order by s.slug, c.entity_key->>'kind', c.confidence desc nulls last, c.entity_key->>'name'`)
).rows;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|of|for|on|in|at)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

let label = (r: Row) => `${r.key.kind ?? ""}|${r.key.name ?? JSON.stringify(r.value)}`;
if (table === "program_practice_area_links") {
  const names = await getDb().execute<{ id: string; name: string; kind: string }>(
    sql`select id, name, kind from programs`,
  );
  const areas = await getDb().execute<{ id: string; slug: string }>(
    sql`select id, slug from practice_areas`,
  );
  const p = new Map(names.rows.map((x) => [x.id, x]));
  const a = new Map<string, string>(areas.rows.map((x) => [x.id, x.slug]));
  label = (r) =>
    `${p.get(r.key.programId ?? "")?.kind ?? "?"}|${p.get(r.key.programId ?? "")?.name ?? "?"} => ${a.get(r.key.practiceAreaId ?? "") ?? "?"}`;
}

/**
 * Programs the school already lists, by kind. A crawl words names differently from one page to
 * the next ("Asylum & Human Rights Clinic", "Corporate Counsel Externship Program"), so a
 * candidate whose name matches a listed one apart from punctuation, "&"/"and" and the word
 * "program" is filed as a duplicate, and the reviewer sees the rest of the list beside the queue.
 */
const listed = new Map<string, { kind: string; name: string }[]>();
const listedLabel = (e: { kind: string; name: string }) => `${e.kind}: ${e.name}`;
const sameProgram = (s: string) =>
  norm(s)
    .replace(/\bprograms?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
if (table === "programs") {
  const existing = await getDb().execute<{ slug: string; kind: string; name: string }>(
    sql`select s.slug, p.kind, p.name from programs p join law_schools s on s.id = p.law_school_id
      where s.slug in (select distinct s2.slug from candidate_changes c
        join law_schools s2 on s2.id = c.law_school_id
        where c.status = 'pending' and c.entity_table = 'programs')
      order by p.kind, p.name`,
  );
  for (const e of existing.rows) listed.set(e.slug, [...(listed.get(e.slug) ?? []), e]);
}

const index: { n: number; id: string }[] = [];
const duplicates: { id: string; of: string }[] = [];
const lines: string[] = [];
const seen = new Map<string, string>();
let school = "";
let n = 0;
for (const r of rows) {
  const text = label(r);
  const k = `${r.slug}|${r.key.kind ?? ""}|${norm(text.split("|").slice(1).join("|"))}`;
  const first = seen.get(k);
  if (first) {
    duplicates.push({ id: r.id, of: first });
    continue;
  }
  const already = (listed.get(r.slug) ?? []).find(
    (e) => e.kind === r.key.kind && sameProgram(e.name) === sameProgram(r.key.name ?? ""),
  );
  if (already) {
    duplicates.push({ id: r.id, of: already.name });
    continue;
  }
  seen.set(k, text.split("|").slice(1).join("|"));
  if (r.slug !== school) {
    school = r.slug;
    lines.push(`## ${school}`);
    const have = listed.get(school);
    if (have?.length) lines.push(`   already listed: ${have.map(listedLabel).join("; ")}`);
  }
  n++;
  index.push({ n, id: r.id });
  lines.push(`${n}|${text}`);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${table}.txt`), lines.join("\n") + "\n");
fs.writeFileSync(path.join(outDir, `${table}.index.json`), JSON.stringify(index));
fs.writeFileSync(path.join(outDir, `${table}.duplicates.json`), JSON.stringify(duplicates));
console.log(`${n} to review, ${duplicates.length} duplicates, ${rows.length} pending in total`);
await getPool().end();
