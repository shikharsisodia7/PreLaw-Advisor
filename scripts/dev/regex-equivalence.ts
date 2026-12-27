/**
 * Developer check: run every expression replaced by linear-time code (Sonar S8786) and its
 * replacement over every stored HTML snapshot (`source_snapshots.raw_content`) and report any
 * input where they disagree. Page-level cases read the whole page; line-level cases read each
 * line of the page's text. Exits non-zero on a mismatch. Usage:
 *   tsx scripts/dev/regex-equivalence.ts
 */
import { isDeepStrictEqual } from "node:util";
import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";

loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sql } = await import("drizzle-orm");
const { htmlToText } = await import("@/ingest/admissions/extract");
const { CASES, oldExpression } = await import("../../tests/support/regex-equivalence");

const rows = await getDb().execute<{ id: string; raw: Buffer }>(sql`
  select id, raw_content as raw from source_snapshots
  where raw_content is not null and content_type ilike 'text/html%'
  order by id`);

const counts = new Map(CASES.map((c) => [c.id, { inputs: 0, mismatches: 0 }]));
let pages = 0;
for (const row of rows.rows) {
  pages++;
  const html = unpackSnapshotBytes(Buffer.from(row.raw)).toString("utf8");
  // Line cases see both the raw markup lines and the visible text lines the parsers read.
  const lines = [...html.split("\n"), ...htmlToText(html).split("\n")];
  for (const c of CASES) {
    const old = oldExpression(c.id);
    const n = counts.get(c.id)!;
    for (const input of c.scope === "page" ? [html] : lines) {
      n.inputs++;
      const r = c.compare(old, input);
      if (!isDeepStrictEqual(r.old, r.new)) {
        n.mismatches++;
        if (n.mismatches <= 3)
          console.log(
            `MISMATCH ${c.id} in snapshot ${row.id}: ${JSON.stringify(input.slice(0, 200))}`,
          );
      }
    }
  }
}

let failed = 0;
for (const [id, n] of counts) {
  console.log(
    `${id.padEnd(20)} ${String(n.inputs).padStart(9)} inputs  ${n.mismatches} mismatches`,
  );
  failed += n.mismatches;
}
console.log(`${pages} snapshots; ${failed} mismatches in total`);
await getPool().end();
process.exit(failed ? 1 : 0);
