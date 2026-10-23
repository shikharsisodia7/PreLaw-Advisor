/**
 * Record what a reviewer read on schools' own J.D. application pages.
 *
 *   npx tsx scripts/admin/admissions-record.ts <digest-dir> <findings.json> --reviewer "Name (role)" [--dry-run]
 *
 * Every value points at a sentence id from admissions-digest.ts ("P2.14"). The sentence is
 * taken from the stored page, so the evidence is the page's own words and a value cannot be
 * recorded without one. Each value enters the review queue like any crawled value and is then
 * approved in the reviewer's name, so it is audited the same way.
 *
 * findings.json, per school slug (every part optional):
 *   {
 *     "req": { "fee": [0, "P1.7"], "feeWaiver": "P1.9", "cas": [true, "P1.22"],
 *              "resume": [true, "P3.4"], "interview": "P3.8", "rolling": [true, "P2.2"],
 *              "url": "P3" },
 *     "deadlines": [["regular", "Application deadline", "2027-06-30", "P2.4", { "inferredYear": false, "binding": null }]],
 *     "tests": [["lsat", true, "P1.13"], ["gre", true, "P1.13"]],
 *     "essays": [["personal_statement", "Personal statement", "required", "P1.27", { "pageLimit": 3 }]],
 *     "recs": [2, null, "P1.10"],
 *     "site": ["https://law.example.edu/", "P1"],
 *     "notPublished": { "recommendations": "P3" }
 *   }
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";

loadEnv();

type Ref = string;
type Finding = {
  req?: {
    fee?: [number, Ref];
    feeWaiver?: Ref;
    cas?: [boolean, Ref];
    resume?: [boolean, Ref];
    interview?: Ref;
    rolling?: [boolean, Ref];
    /** A page id, or "keep" to leave the recorded link unchanged. */
    url?: Ref;
  };
  deadlines?: [
    string,
    string,
    string,
    Ref,
    { inferredYear?: boolean; binding?: boolean | null }?,
  ][];
  tests?: [string, boolean, Ref][];
  essays?: [string, string, string, Ref, { pageLimit?: number; wordLimit?: number }?][];
  recs?: [number | null, number | null, Ref];
  /** The school's working web address, with a page read there, when the recorded one is dead. */
  site?: [string, Ref];
  notPublished?: Record<string, Ref>;
};
type Index = Record<
  string,
  {
    pages: {
      n: number;
      url: string;
      snapshotId: string | null;
      title?: string;
      sentences: string[];
      mentionsCycle: boolean;
      mentionsEarlierCycle: boolean;
    }[];
  }
>;

const [dir, file] = process.argv.slice(2);
const reviewerIdx = process.argv.indexOf("--reviewer");
const reviewer = reviewerIdx >= 0 ? process.argv[reviewerIdx + 1] : undefined;
const dryRun = process.argv.includes("--dry-run");
if (!dir || !file || !reviewer) {
  console.error(
    'Usage: npx tsx scripts/admin/admissions-record.ts <digest-dir> <findings.json> --reviewer "Name (role)"',
  );
  process.exit(2);
}

const DEADLINE_KINDS = new Set([
  "regular",
  "priority",
  "final",
  "early_decision",
  "early_decision_2",
  "scholarship",
  "financial_aid",
  "seat_deposit",
  "application_open",
]);
const TESTS = new Set(["lsat", "gre", "jd_next"]);
const ESSAY_KINDS = new Set([
  "personal_statement",
  "addendum",
  "why_school",
  "diversity",
  "supplemental",
  "optional",
]);
const NOT_PUBLISHED_DIMENSIONS = new Set([
  "applicationRequirements",
  "applicationDeadline",
  "testPolicy",
  "essays",
  "recommendations",
]);

async function main() {
  const { getDb, getPool } = await import("@/lib/db/client");
  const { and, eq, sql } = await import("drizzle-orm");
  const schema = await import("@/db/schema");
  const { applyRecord, startRun, finishRun, flush } = await import("@/ingest/store");
  const { setCoverageStateDb } = await import("@/ingest/coverage-states");
  const { approveCandidate } = await import("@/server/review-core");
  const { ensureCycle } = await import("@/lib/db/cycles");
  const { currentCycle } = await import("@/lib/cycles");

  const index = JSON.parse(fs.readFileSync(path.join(dir!, "digest.index.json"), "utf8")) as Index;
  const findings = JSON.parse(fs.readFileSync(file!, "utf8")) as Record<string, Finding>;
  const db = getDb();
  const info = currentCycle();
  const cycle = await ensureCycle(info.label);
  if (!cycle) throw new Error("No current cycle");

  const today = new Date().toISOString().slice(0, 10);
  const problems: string[] = [];
  const resolve = (slug: string, ref: Ref) => {
    const m = /^P(\d+)(?:\.(\d+))?$/.exec(ref);
    const page = m ? index[slug]?.pages.find((p) => p.n === Number(m[1])) : undefined;
    if (!m || !page) {
      problems.push(`${slug}: unknown reference ${ref}`);
      return null;
    }
    const sentence = m[2] ? page.sentences[Number(m[2]) - 1] : "";
    if (m[2] && !sentence) {
      problems.push(`${slug}: unknown sentence ${ref}`);
      return null;
    }
    return { page, sentence: sentence ?? "" };
  };

  // Validate everything before writing anything.
  for (const [slug, f] of Object.entries(findings)) {
    if (!index[slug]) problems.push(`${slug}: not in the digest`);
    for (const d of f.deadlines ?? []) {
      if (!DEADLINE_KINDS.has(d[0])) problems.push(`${slug}: deadline kind ${d[0]}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d[2]) || d[2] < info.startsOn || d[2] > info.endsOn)
        problems.push(`${slug}: date ${d[2]} is outside the ${info.label} cycle`);
      const r = resolve(slug, d[3]);
      // The day of the month must be printed in the sentence that is cited.
      if (r && !new RegExp(`\\b0?${Number(d[2].slice(8))}(st|nd|rd|th)?\\b`).test(r.sentence))
        problems.push(`${slug}: ${d[3]} does not print the day in ${d[2]}`);
      // A date printed without a year is never taken from a page that names only an earlier cycle.
      if (r && d[4]?.inferredYear && r.page.mentionsEarlierCycle)
        problems.push(`${slug}: ${d[3]} is on a page that names only an earlier cycle`);
      if (r && !d[4]?.inferredYear && !r.sentence.includes(d[2].slice(0, 4)))
        problems.push(`${slug}: ${d[3]} does not print the year in ${d[2]}`);
    }
    for (const t of f.tests ?? []) {
      if (!TESTS.has(t[0])) problems.push(`${slug}: test ${t[0]}`);
      resolve(slug, t[2]);
    }
    for (const e of f.essays ?? []) {
      if (!ESSAY_KINDS.has(e[0])) problems.push(`${slug}: essay kind ${e[0]}`);
      if (!["required", "optional"].includes(e[2])) problems.push(`${slug}: requirement ${e[2]}`);
      resolve(slug, e[3]);
    }
    if (f.recs) resolve(slug, f.recs[2]);
    if (f.site) {
      const r = resolve(slug, f.site[1]);
      let host = "";
      try {
        host = new URL(f.site[0]).host.replace(/^www./, "");
      } catch {
        problems.push(`${slug}: site ${f.site[0]} is not a web address`);
      }
      // The page cited must have been read on the address being recorded.
      if (r && host && new URL(r.page.url).host.replace(/^www./, "") !== host)
        problems.push(`${slug}: ${f.site[1]} was not read on ${host}`);
    }
    for (const v of Object.values(f.req ?? {})) {
      if (v === "keep") continue;
      resolve(slug, typeof v === "string" ? v : v[1]);
    }
    if (f.req?.fee) {
      const r = resolve(slug, f.req.fee[1]);
      const fee = f.req.fee[0];
      if (r && fee > 0 && !r.sentence.replace(/,/g, "").includes(String(fee)))
        problems.push(`${slug}: ${f.req.fee[1]} does not print the fee ${fee}`);
    }
    for (const [dim, ref] of Object.entries(f.notPublished ?? {})) {
      if (!NOT_PUBLISHED_DIMENSIONS.has(dim)) problems.push(`${slug}: dimension ${dim}`);
      resolve(slug, ref);
    }
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  if (dryRun) {
    console.info(`${Object.keys(findings).length} schools validated. Nothing written.`);
    await getPool().end();
    return;
  }

  const REVIEW = {
    rule: "reviewer_reading_requires_review_record",
    passed: false,
    message: "Read by a reviewer on the school's own page",
  };
  const ctx = await startRun(db, "admissions", { reviewerReading: true }, { log: () => undefined });
  const tally = { schools: 0, proposed: 0, approved: 0, failed: 0, states: 0 };

  for (const [slug, f] of Object.entries(findings)) {
    const [school] = await db
      .select({ id: schema.lawSchools.id })
      .from(schema.lawSchools)
      .where(eq(schema.lawSchools.slug, slug));
    if (!school) throw new Error(`No school ${slug}`);
    const lawSchoolId = school.id;
    const base = {
      lawSchoolId,
      parserVersion: "reviewer-reading-v1",
      checks: [REVIEW],
      confidence: 0.95,
    };
    tally.schools++;

    if (f.site) {
      const r = resolve(slug, f.site[1])!;
      const [was] = await db
        .select({ url: schema.lawSchools.websiteUrl })
        .from(schema.lawSchools)
        .where(eq(schema.lawSchools.id, lawSchoolId));
      await applyRecord(ctx, {
        ...base,
        table: schema.lawSchools,
        tableName: "law_schools",
        key: { id: lawSchoolId },
        values: { websiteUrl: f.site[0] },
        provenance: false,
        snapshotId: r.page.snapshotId,
        evidence: `The recorded address ${was?.url ?? "(none)"} did not answer on ${today}. The school's pages were read at ${r.page.url} (“${r.page.title ?? ""}”).`,
      });
    }

    if (f.req) {
      const q = f.req;
      const parts = [q.fee, q.cas, q.resume, q.rolling]
        .filter((x): x is [number | boolean, Ref] => !!x)
        .map((x) => x[1])
        .concat([q.feeWaiver, q.interview].filter((x): x is Ref => !!x));
      const keepUrl = q.url === "keep";
      const first = resolve(slug, keepUrl ? parts[0]! : (q.url ?? parts[0]!))!;
      // "keep" leaves the recorded application link alone when only one field is being added.
      const values: Record<string, unknown> = keepUrl
        ? {}
        : { applicationUrl: first.page.url, sourceUrl: first.page.url };
      if (q.fee) values.applicationFee = q.fee[0];
      if (q.feeWaiver) values.feeWaiverInfo = resolve(slug, q.feeWaiver)!.sentence;
      if (q.cas) values.casRequired = q.cas[0];
      if (q.resume) values.resumeRequired = q.resume[0];
      if (q.rolling) values.rollingAdmissions = q.rolling[0];
      if (q.interview) values.interviewPolicy = resolve(slug, q.interview)!.sentence;
      if (!keepUrl)
        await db
          .update(schema.lawSchools)
          .set({ admissionsUrl: first.page.url })
          .where(eq(schema.lawSchools.id, lawSchoolId));
      await applyRecord(ctx, {
        ...base,
        table: schema.admissionsRequirements,
        tableName: "admissions_requirements",
        key: { lawSchoolId, cycleId: cycle.id, track: "full_time" },
        values,
        snapshotId: first.page.snapshotId,
        evidence: parts.map((r) => `• ${resolve(slug, r)!.sentence}`).join("\n"),
      });
    }
    for (const d of f.deadlines ?? []) {
      const r = resolve(slug, d[3])!;
      const inferred = !!d[4]?.inferredYear;
      // The same date of the same kind already published under another label is a duplicate.
      const same = await db.execute(sql`
        select 1 from application_deadlines
        where law_school_id = ${lawSchoolId} and cycle_id = ${cycle.id} and kind = ${d[0]}
          and deadline_date = ${d[2]} and verification_status = 'verified' and label <> ${d[1]}
        limit 1`);
      if (same.rows.length) {
        console.info(`${slug}: ${d[0]} ${d[2]} is already published; skipped as a duplicate`);
        continue;
      }
      await applyRecord(ctx, {
        ...base,
        table: schema.applicationDeadlines,
        tableName: "application_deadlines",
        key: { lawSchoolId, cycleId: cycle.id, track: "full_time", kind: d[0], label: d[1] },
        values: {
          deadlineDate: d[2],
          binding: d[4]?.binding ?? null,
          notes: !inferred
            ? null
            : r.page.mentionsCycle
              ? `The page prints this date without a year; the year follows from its reference to the ${info.label} cycle.`
              : `The school's application page prints this date without a year. It was read on ${today} and is shown as the next such date in the ${info.label} cycle. Confirm the date with the school.`,
          sourceUrl: r.page.url,
        },
        snapshotId: r.page.snapshotId,
        evidence: !inferred
          ? r.sentence
          : r.page.mentionsCycle
            ? `[Year not printed; taken from the page's reference to the ${info.label} cycle] ${r.sentence}`
            : `[Year not printed; page read ${today}] ${r.sentence}`,
      });
    }
    for (const t of f.tests ?? []) {
      const r = resolve(slug, t[2])!;
      await applyRecord(ctx, {
        ...base,
        table: schema.testPolicies,
        tableName: "test_policies",
        key: { lawSchoolId, cycleId: cycle.id, test: t[0] },
        values: { accepted: t[1], sourceUrl: r.page.url },
        snapshotId: r.page.snapshotId,
        evidence: r.sentence,
      });
    }
    for (const e of f.essays ?? []) {
      const r = resolve(slug, e[3])!;
      await applyRecord(ctx, {
        ...base,
        table: schema.essayPrompts,
        tableName: "essay_prompts",
        key: { lawSchoolId, cycleId: cycle.id, kind: e[0], title: e[1] },
        values: {
          requirement: e[2],
          pageLimit: e[4]?.pageLimit ?? null,
          wordLimit: e[4]?.wordLimit ?? null,
          sourceUrl: r.page.url,
        },
        snapshotId: r.page.snapshotId,
        evidence: r.sentence,
      });
    }
    if (f.recs) {
      const r = resolve(slug, f.recs[2])!;
      await applyRecord(ctx, {
        ...base,
        table: schema.recommendationRequirements,
        tableName: "recommendation_requirements",
        key: { lawSchoolId, cycleId: cycle.id },
        values: {
          requiredCount: f.recs[0],
          minimumCount: f.recs[0],
          maximumCount: f.recs[1],
          sourceUrl: r.page.url,
        },
        snapshotId: r.page.snapshotId,
        evidence: r.sentence,
      });
    }
    await flush(ctx);

    const pending = await db
      .select({ id: schema.candidateChanges.id })
      .from(schema.candidateChanges)
      .where(
        and(
          eq(schema.candidateChanges.runId, ctx.runId),
          eq(schema.candidateChanges.lawSchoolId, lawSchoolId),
          eq(schema.candidateChanges.status, "pending"),
        ),
      );
    tally.proposed += pending.length;
    for (const p of pending) {
      const res = await approveCandidate(
        db,
        p.id,
        "Read on the school's own first-year J.D. application page; the value is stated in the quoted sentence.",
        { userId: null, label: reviewer! },
      );
      if (res.ok) tally.approved++;
      else {
        tally.failed++;
        console.error(`${slug}: ${p.id} ${JSON.stringify(res)}`);
      }
    }

    for (const [dim, ref] of Object.entries(f.notPublished ?? {})) {
      const r = resolve(slug, ref)!;
      const pages = index[slug]!.pages.map((p) => p.url).join(", ");
      const ok = await setCoverageStateDb(db, {
        lawSchoolId,
        cycleId: cycle.id,
        dimension: dim as "essays",
        state: "verified_not_published",
        reason: `The school's J.D. application pages do not state this. Pages read: ${pages}`,
        sourceUrl: r.page.url,
        snapshotId: r.page.snapshotId,
        determinedBy: reviewer!,
        runId: ctx.runId,
      });
      if (ok) tally.states++;
    }
  }
  await finishRun(ctx);
  console.info(JSON.stringify(tally));
  void sql;
  await getPool().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
