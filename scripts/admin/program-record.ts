/**
 * Record programs a reviewer read on a school's own page, for sites the crawler cannot read
 * (for example a certificate chain Node does not trust, or a page that answers 403 to it).
 *
 *   npx tsx scripts/admin/program-record.ts <programs.json> --reviewer "Name (role)" [--dry-run]
 *
 * programs.json is a list of
 *   { "school": "<slug>", "kind": "joint_degree", "name": "J.D./M.B.A.",
 *     "partnerDegree": "M.B.A.", "degreePairing": "J.D./M.B.A.", "url": null,
 *     "sourceUrl": "https://…", "pageTitle": "…", "evidence": "the page's own words",
 *     "readOn": "2026-12-14" }
 *
 * Each program enters the review queue like a crawled one and is then approved in the reviewer's
 * name, with the quoted words and the page in the note. A program the school already lists under
 * the same name (apart from punctuation, "&"/"and" and the word "program") is skipped.
 */
import fs from "node:fs";
import { loadEnv } from "../lib/load-env";

loadEnv();

type Entry = {
  school: string;
  kind: string;
  name: string;
  partnerDegree?: string | null;
  degreePairing?: string | null;
  url?: string | null;
  sourceUrl: string;
  pageTitle: string;
  evidence: string;
  readOn: string;
};

const args = process.argv.slice(2);
const file = args[0];
const ri = args.indexOf("--reviewer");
const reviewer = ri >= 0 ? args[ri + 1] : undefined;
const dryRun = args.includes("--dry-run");
if (!file || !reviewer) {
  console.error(
    'Usage: npx tsx scripts/admin/program-record.ts <programs.json> --reviewer "Name (role)" [--dry-run]',
  );
  process.exit(2);
}

const entries = JSON.parse(fs.readFileSync(file, "utf8")) as Entry[];
for (const e of entries) {
  if (!e.school || !e.kind || !e.name || !e.sourceUrl || !e.evidence || !e.readOn)
    throw new Error(`Incomplete entry: ${JSON.stringify(e)}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.readOn)) throw new Error(`readOn must be a date: ${e.readOn}`);
}

const { and, eq } = await import("drizzle-orm");
const schema = await import("@/db/schema");
const { getDb, getPool } = await import("@/lib/db/client");
const { applyRecord, startRun, finishRun } = await import("@/ingest/store");
const { approveCandidate } = await import("@/server/review-core");

const sameProgram = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|of|for|on|in|at|programs?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const db = getDb();
const ctx = await startRun(db, "programs", { reviewerReading: true }, { dryRun, log: () => {} });
const tally = { recorded: 0, skipped: 0, failed: 0 };
for (const e of entries) {
  const [school] = await db
    .select({ id: schema.lawSchools.id })
    .from(schema.lawSchools)
    .where(eq(schema.lawSchools.slug, e.school))
    .limit(1);
  if (!school) throw new Error(`No school ${e.school}`);
  const listed = await db
    .select({ name: schema.programs.name })
    .from(schema.programs)
    .where(and(eq(schema.programs.lawSchoolId, school.id), eq(schema.programs.kind, e.kind)));
  const already = listed.find((p) => sameProgram(p.name) === sameProgram(e.name));
  if (already) {
    console.log(`skip ${e.school}: ${e.name} (listed as "${already.name}")`);
    tally.skipped++;
    continue;
  }
  if (dryRun) {
    console.log(`[dry-run] ${e.school}: ${e.kind} ${e.name}`);
    continue;
  }
  const evidence = `${e.evidence} — on “${e.pageTitle}” (${e.sourceUrl})`;
  const res = await applyRecord(ctx, {
    table: schema.programs,
    tableName: "programs",
    key: { lawSchoolId: school.id, kind: e.kind, name: e.name },
    values: {
      description: null,
      partnerDegree: e.partnerDegree ?? null,
      degreePairing: e.degreePairing ?? null,
      url: e.url ?? null,
      sourceUrl: e.sourceUrl,
      evidenceExcerpt: e.evidence.slice(0, 500),
      status: "active",
    },
    lawSchoolId: school.id,
    snapshotId: null,
    parserVersion: "reviewer-reading",
    checks: [
      {
        rule: "crawled_value_requires_admin_review",
        passed: false,
        message: "Read by a reviewer on the school's own page",
      },
    ],
    confidence: 1,
    evidence,
  });
  const [cand] = await db
    .select({ id: schema.candidateChanges.id })
    .from(schema.candidateChanges)
    .where(
      and(
        eq(schema.candidateChanges.runId, ctx.runId),
        eq(schema.candidateChanges.lawSchoolId, school.id),
        eq(schema.candidateChanges.status, "pending"),
        eq(schema.candidateChanges.field, "__record__"),
      ),
    )
    .orderBy(schema.candidateChanges.createdAt)
    .limit(1);
  if (res.action !== "pending" || !cand) {
    console.error(`${e.school}: ${e.name} was not queued (${res.action})`);
    tally.failed++;
    continue;
  }
  const note = `Read on ${e.sourceUrl} on ${e.readOn}: “${e.evidence.replace(/\s+/g, " ").slice(0, 1500)}”`;
  const ok = await approveCandidate(db, cand.id, note, { userId: null, label: reviewer });
  if (ok.ok) tally.recorded++;
  else {
    tally.failed++;
    console.error(`${e.school}: ${e.name} ${JSON.stringify(ok)}`);
  }
}
await finishRun(ctx);
console.log(JSON.stringify(tally));
await getPool().end();
