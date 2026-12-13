import { createHash } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  externalScholarshipChecks,
  externalScholarshipPracticeAreas,
  externalScholarshipRevisions,
  externalScholarships,
  practiceAreas,
  type ScholarshipAutoCheckResult,
} from "@/db/schema";
import { DEFAULT_TIME_ZONE, addDays, formatDateOnly, todayIn } from "@/lib/deadlines";
import { RECORDED_CLAIM_DAYS } from "@/lib/scholarships/status";
import { politeFetch, type FetchFailure } from "../http";
import { bodyText, missingExcerpts } from "../scholarships/page-text";
import { SCHOLARSHIP_SEED } from "../scholarships/seed";
import {
  SEED_REVIEWER,
  joinedEvidence,
  validateScholarshipSeed,
  verificationTimestamp,
  type ScholarshipSeed,
} from "../scholarships/types";
import { fetchFailureToError, recordError, valuesEqual, type RunContext } from "../store";

/**
 * npm run data:scholarships [-- --dry-run]             load the reviewed seed (default)
 * npm run data:scholarships -- reverify [--limit N] [--slug s] [--dry-run]
 * npm run data:scholarships -- expire [--dry-run]
 *
 * load: makes `external_scholarships` match `src/ingest/scholarships/seed.ts`. Inserts new
 *   records, updates changed ones (keeping the previous values as a revision) and never deletes:
 *   a record that leaves the seed is reported, and a discontinued scholarship is marked in the
 *   seed instead. Re-running it changes nothing.
 * reverify: fetches each verified scholarship's page (robots.txt respected) and checks that the
 *   stored evidence excerpts still appear. It records the result and flags changed or broken
 *   pages for review. It never changes verification, availability or any published field.
 * expire: records scholarships whose fixed deadline has passed (the public status already says
 *   "closed for this cycle", derived from the date) and asks a reviewer to read the next cycle.
 */

type Db = RunContext["db"];
type Row = typeof externalScholarships.$inferSelect;
export type ScholarshipJobMode = "load" | "reverify" | "expire";

/** Automated failures in a row before a scholarship is flagged for a person. */
export const SCHOLARSHIP_FAILURE_FLAG = 3;

/** The columns the seed controls, as stored. */
export function seedValues(x: ScholarshipSeed) {
  return {
    slug: x.slug,
    name: x.name,
    provider: x.provider,
    sponsorType: x.sponsorType,
    sourceUrl: x.sourceUrl,
    applicationUrl: x.applicationUrl,
    amountText: x.amountText,
    amountMinUsd: x.amountMinUsd,
    amountMaxUsd: x.amountMaxUsd,
    eligibility: x.eligibility,
    academicRequirements: x.academicRequirements,
    geographyScope: x.geographyScope,
    geographyStates: [...x.geographyStates].sort((a, b) => a.localeCompare(b)),
    geographyNote: x.geographyNote,
    audienceStages: x.audienceStages,
    renewable: x.renewable,
    opensOn: x.opensOn,
    opensText: x.opensText,
    deadline: x.deadline,
    deadlineKind: x.deadlineKind,
    deadlineText: x.deadlineText,
    deadlineCycle: x.deadlineCycle,
    recurrence: x.recurrence,
    availability: x.availability,
    evidence: x.evidence,
    evidenceExcerpt: joinedEvidence(x.evidence),
    fetchMethod: x.fetchMethod,
    retrievedAt: verificationTimestamp(x.retrievedOn),
    reviewNote: x.reviewNote,
  };
}
type SeedColumns = ReturnType<typeof seedValues>;

/** Why a seed record is not listed until a person reviews it. */
export const AWAITING_REVIEW =
  "Awaiting a reviewer. The research step checked each excerpt against the provider's page; read the page yourself and choose “Verify and list”.";

/**
 * The verification state a seed record carries. Nothing is published automatically: by
 * default every record loads as `pending_review` and a reviewer lists it from
 * /admin/scholarships. Only an explicit `--publish-reviewed` run by the site owner accepts
 * the delegated review in the seed and lists records directly; a record with `hold` is never
 * listed that way.
 */
export function seedReviewState(x: ScholarshipSeed, publish = false) {
  return publish && !x.hold
    ? {
        verificationStatus: "verified" as const,
        lastVerifiedAt: verificationTimestamp(x.retrievedOn),
        reviewedBy: SEED_REVIEWER,
        needsReview: false,
        needsReviewReason: null,
      }
    : {
        verificationStatus: "pending_review" as const,
        lastVerifiedAt: null,
        reviewedBy: null,
        needsReview: true,
        needsReviewReason: x.hold ?? AWAITING_REVIEW,
      };
}

/**
 * Whether the seed may set the stored verification state. The seed owns a state it set itself
 * (never reviewed, or reviewed only by the seed). A person's decision (confirm, withdraw, list)
 * wins until the seed is re-researched on a later day.
 */
export function seedOwnsReviewState(
  prev: Pick<Row, "lastVerifiedAt" | "reviewedBy">,
  x: ScholarshipSeed,
) {
  if (prev.reviewedBy === null || prev.reviewedBy === SEED_REVIEWER) return true;
  const read = verificationTimestamp(x.retrievedOn).getTime();
  return prev.lastVerifiedAt ? read > prev.lastVerifiedAt.getTime() : true;
}

/** Objects with their keys sorted, so jsonb (which reorders keys) compares equal to the seed. */
function sortedKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortedKeys);
  if (v && typeof v === "object" && !(v instanceof Date))
    return Object.fromEntries(
      Object.keys(v)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortedKeys((v as Record<string, unknown>)[k])]),
    );
  return v;
}

/** Field-by-field differences between the stored row and the seed (empty when unchanged). */
export function seedDiff<T extends SeedColumns>(
  prev: Partial<Row>,
  next: T,
): Record<string, { from: unknown; to: unknown }> {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of Object.keys(next) as (keyof T)[]) {
    const a = prev[k as keyof Row];
    const b = next[k];
    const same =
      a instanceof Date && b instanceof Date
        ? a.getTime() === b.getTime()
        : valuesEqual(sortedKeys(a), sortedKeys(b));
    if (!same) diff[k as string] = { from: a ?? null, to: b ?? null };
  }
  return diff;
}

async function areaIds(db: Db): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: practiceAreas.id, slug: practiceAreas.slug })
    .from(practiceAreas);
  return new Map(rows.map((r) => [r.slug, r.id]));
}

async function linkedAreas(db: Db, scholarshipId: string): Promise<string[]> {
  const rows = await db
    .select({ slug: practiceAreas.slug })
    .from(externalScholarshipPracticeAreas)
    .innerJoin(practiceAreas, eq(practiceAreas.id, externalScholarshipPracticeAreas.practiceAreaId))
    .where(eq(externalScholarshipPracticeAreas.scholarshipId, scholarshipId));
  return rows.map((r) => r.slug).sort();
}

async function syncAreas(
  db: Db,
  scholarshipId: string,
  want: string[],
  ids: Map<string, string>,
): Promise<void> {
  await db
    .delete(externalScholarshipPracticeAreas)
    .where(eq(externalScholarshipPracticeAreas.scholarshipId, scholarshipId));
  if (want.length)
    await db
      .insert(externalScholarshipPracticeAreas)
      .values(want.map((slug) => ({ scholarshipId, practiceAreaId: ids.get(slug)! })))
      .onConflictDoNothing();
}

/** Insert or update one seed record; returns what happened. */
/**
 * The columns that clear the expiry flag when a new cycle's deadline arrives. When the seed does
 * not own the review state, the review flag the expire job set is cleared with it.
 */
function expiryClearing(owns: boolean) {
  if (owns) return { expiredOn: null };
  return { expiredOn: null, needsReview: false, needsReviewReason: null };
}

async function loadOne(
  ctx: RunContext,
  x: ScholarshipSeed,
  prev: Row | undefined,
  ids: Map<string, string>,
  publish: boolean,
): Promise<"inserted" | "updated" | "unchanged"> {
  const content = seedValues(x);
  const wantAreas = [...x.practiceAreas].sort((a, b) => a.localeCompare(b));
  if (!prev) {
    if (ctx.dryRun) return "inserted";
    await ctx.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(externalScholarships)
        .values({ ...content, ...seedReviewState(x, publish) })
        .returning({ id: externalScholarships.id });
      await syncAreas(tx as unknown as Db, row!.id, wantAreas, ids);
    });
    return "inserted";
  }
  const owns = seedOwnsReviewState(prev, x);
  const values = owns ? { ...content, ...seedReviewState(x, publish) } : content;
  const diff = seedDiff(prev, values);
  const haveAreas = await linkedAreas(ctx.db, prev.id);
  if (!valuesEqual(haveAreas, wantAreas)) diff.practiceAreas = { from: haveAreas, to: wantAreas };
  if (!Object.keys(diff).length) return "unchanged";
  if (ctx.dryRun) return "updated";
  // A new cycle's deadline clears the expiry flag the expire job set for the old one.
  const newCycle = "deadline" in diff || "deadlineKind" in diff;
  const clearExpiry = newCycle && prev.expiredOn !== null ? expiryClearing(owns) : {};
  await ctx.db.transaction(async (tx) => {
    await tx.insert(externalScholarshipRevisions).values({
      scholarshipId: prev.id,
      origin: "seed",
      previous: Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.from])),
      diff,
      actor: SEED_REVIEWER,
      note: `Seed updated (${Object.keys(diff).join(", ")}).`,
    });
    await tx
      .update(externalScholarships)
      .set({ ...values, ...clearExpiry, updatedAt: new Date() })
      .where(eq(externalScholarships.id, prev.id));
    if ("practiceAreas" in diff) await syncAreas(tx as unknown as Db, prev.id, wantAreas, ids);
  });
  return "updated";
}

/** The seed's own problems, then each practice area the database does not have. */
function seedProblems(seed: readonly ScholarshipSeed[], ids: Map<string, string>): string[] {
  const problems = validateScholarshipSeed(seed);
  for (const x of seed)
    for (const a of x.practiceAreas)
      if (!ids.has(a)) problems.push(`${x.slug}: unknown practice area ${a}`);
  return problems;
}

export async function loadScholarshipSeed(
  ctx: RunContext,
  seed: readonly ScholarshipSeed[] = SCHOLARSHIP_SEED,
  opts: { publish?: boolean } = {},
): Promise<Record<string, unknown>> {
  const publish = opts.publish === true;
  const ids = await areaIds(ctx.db);
  const problems = seedProblems(seed, ids);
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "scholarship_seed", message: p });
    return { loaded: false, problems };
  }
  ctx.counters.seen += seed.length;
  const existing = new Map(
    (await ctx.db.select().from(externalScholarships)).map((r) => [r.slug, r]),
  );
  const counts = { inserted: 0, updated: 0, unchanged: 0 };
  for (const x of seed) {
    const outcome = await loadOne(ctx, x, existing.get(x.slug), ids, publish);
    counts[outcome]++;
    if (outcome !== "unchanged") ctx.log(`  ${outcome === "inserted" ? "+" : "~"} ${x.slug}`);
  }
  if (!ctx.dryRun) {
    ctx.counters.inserted += counts.inserted;
    ctx.counters.updated += counts.updated;
  }
  ctx.counters.unchanged += counts.unchanged;
  const slugs = new Set(seed.map((x) => x.slug));
  const outsideSeed = [...existing.keys()].filter((k) => !slugs.has(k));
  return {
    loaded: !ctx.dryRun,
    dryRun: ctx.dryRun,
    scholarships: seed.length,
    published: publish,
    ...counts,
    outsideSeed,
  };
}

// ── Re-verification ─────────────────────────────────────────────────────────

/**
 * Fewer readable characters than this means the crawler did not get the page itself (a page
 * rendered by script, or a bot check). That is a failed read, not evidence the page changed.
 */
export const MIN_READABLE_TEXT = 300;

/** The result of a successful fetch: confirmed, changed, or unreadable (fetch_failed). */
export function readResult(
  status: number,
  text: string,
  missing: string[],
): { result: ScholarshipAutoCheckResult; note: string | null } {
  if (status === 202 || text.replace(/\s+/g, " ").trim().length < MIN_READABLE_TEXT)
    return {
      result: "fetch_failed",
      note: "The page returned almost no readable text (rendered by script, or a bot check). This is not evidence that it changed.",
    };
  return missing.length ? { result: "changed", note: null } : { result: "confirmed", note: null };
}

/** What a failed fetch means for a scholarship page. */
export function failureResult(
  f: Pick<FetchFailure, "code" | "status">,
): ScholarshipAutoCheckResult {
  if (f.status === 404 || f.status === 410) return "not_found";
  if (f.code === "robots_disallowed" || f.status === 401 || f.status === 403 || f.status === 429)
    return "blocked";
  return "fetch_failed";
}

/** The flag a check result raises (null when nothing needs a person). */
export function flagFor(
  result: ScholarshipAutoCheckResult,
  failures: number,
  missing: string[],
): string | null {
  if (result === "changed")
    return `Evidence no longer found on the provider's page (${missing.join(", ")}). Read the page and update the record.`;
  if (result === "not_found") return "The provider's page returned 404/410 (broken link).";
  if (failures >= SCHOLARSHIP_FAILURE_FLAG)
    return `${failures} automated checks in a row could not read the provider's page (${result}). Check it by hand.`;
  return null;
}

async function checkOne(ctx: RunContext, row: Row) {
  const res = await politeFetch(row.sourceUrl, {
    respectRobots: true,
    retries: 1,
    timeoutMs: 30_000,
  });
  let result: ScholarshipAutoCheckResult;
  let missing: string[] = [];
  let hash: string | null = row.pageTextHash;
  let httpStatus: number | null;
  let finalUrl: string | null = null;
  let readNote: string | null = null;
  if (res.ok) {
    const text = await bodyText(res.contentType, res.body);
    const absent = missingExcerpts(text, row.evidence as Record<string, string>);
    const read = readResult(res.status, text, absent);
    result = read.result;
    readNote = read.note;
    missing = result === "changed" ? absent : [];
    if (result !== "fetch_failed") hash = createHash("sha256").update(text).digest("hex");
    httpStatus = res.status;
    finalUrl = res.finalUrl;
  } else {
    result = failureResult(res);
    httpStatus = res.status;
    await recordError(ctx, { ...fetchFailureToError(res), details: { scholarship: row.slug } });
  }
  // The application link, when it is a separate page: a broken one is flagged too.
  let applicationNote: string | null = null;
  if (row.applicationUrl && row.applicationUrl !== row.sourceUrl) {
    const app = await politeFetch(row.applicationUrl, {
      respectRobots: true,
      retries: 1,
      timeoutMs: 30_000,
    });
    if (!app.ok && failureResult(app) === "not_found")
      applicationNote = `The application link returned ${app.status} (broken link).`;
  }
  const ok = result === "confirmed" || result === "changed";
  const failures = ok ? 0 : row.consecutiveCheckFailures + 1;
  const flag = flagFor(result, failures, missing) ?? applicationNote;
  return { result, missing, hash, httpStatus, finalUrl, failures, flag, note: flag ?? readNote };
}

export async function reverifyScholarships(
  ctx: RunContext,
  opts: { limit?: number; slug?: string } = {},
): Promise<Record<string, unknown>> {
  // Every record but a discontinued one is checked, listed or not, so a reviewer sees a broken
  // link before listing it. A check never changes verification or availability.
  const notDiscontinued = sql`${externalScholarships.availability} <> 'discontinued'`;
  const where = opts.slug
    ? and(notDiscontinued, eq(externalScholarships.slug, opts.slug))
    : notDiscontinued;
  const rows = await ctx.db
    .select()
    .from(externalScholarships)
    .where(where)
    .orderBy(
      sql`${externalScholarships.lastAutoCheckAt} asc nulls first`,
      asc(externalScholarships.slug),
    )
    .limit(opts.limit ?? 1000);
  const tally: Record<string, number> = {};
  const flagged: string[] = [];
  for (const row of rows) {
    ctx.counters.seen++;
    const c = await checkOne(ctx, row);
    tally[c.result] = (tally[c.result] ?? 0) + 1;
    const missing = c.missing.length ? ` (missing: ${c.missing.join(", ")})` : "";
    ctx.log(`  ${c.result.padEnd(12)} ${row.slug}${missing}`);
    if (c.flag) flagged.push(row.slug);
    if (ctx.dryRun) continue;
    const now = new Date();
    await ctx.db.transaction(async (tx) => {
      await tx.insert(externalScholarshipChecks).values({
        scholarshipId: row.id,
        method: "automated_fetch",
        result: c.result,
        httpStatus: c.httpStatus,
        finalUrl: c.finalUrl,
        missingEvidence: c.missing,
        note: c.note,
        actor: "npm run data:scholarships -- reverify",
      });
      await tx
        .update(externalScholarships)
        .set({
          lastAutoCheckAt: now,
          lastAutoCheckResult: c.result,
          consecutiveCheckFailures: c.failures,
          pageTextHash: c.hash,
          ...(c.flag ? { needsReview: true, needsReviewReason: c.flag } : {}),
        })
        .where(eq(externalScholarships.id, row.id));
    });
    ctx.counters.updated++;
  }
  return { mode: "reverify", checked: rows.length, results: tally, flagged, dryRun: ctx.dryRun };
}

// ── Expiry ──────────────────────────────────────────────────────────────────

export async function expireScholarships(
  ctx: RunContext,
  today = todayIn(DEFAULT_TIME_ZONE),
): Promise<Record<string, unknown>> {
  const s = externalScholarships;
  const expired = await ctx.db
    .select({ id: s.id, slug: s.slug, deadline: s.deadline, cycle: s.deadlineCycle })
    .from(s)
    .where(
      and(
        eq(s.verificationStatus, "verified"),
        eq(s.deadlineKind, "fixed"),
        sql`${s.deadline} < ${today}::date`,
        sql`${s.expiredOn} is null`,
        sql`${s.availability} <> 'discontinued'`,
      ),
    );
  // A recorded "accepting"/"upcoming" with no dated deadline stops counting after
  // RECORDED_CLAIM_DAYS (the status rules); ask a person to read the page again.
  const stale = await ctx.db
    .select({ id: s.id, slug: s.slug })
    .from(s)
    .where(
      and(
        eq(s.verificationStatus, "verified"),
        sql`${s.deadlineKind} <> 'fixed'`,
        inArray(s.availability, ["accepting", "upcoming"]),
        sql`(${s.lastVerifiedAt} at time zone ${DEFAULT_TIME_ZONE})::date < ${addDays(today, -RECORDED_CLAIM_DAYS)}::date`,
        eq(s.needsReview, false),
      ),
    );
  ctx.counters.seen += expired.length + stale.length;
  if (!ctx.dryRun) {
    for (const e of expired) {
      const cycle = e.cycle ? `${e.cycle} ` : "";
      const reason = `The ${cycle}deadline (${formatDateOnly(e.deadline)}) passed. Read the provider's page for the next cycle and update the seed.`;
      await ctx.db.transaction(async (tx) => {
        await tx
          .update(s)
          .set({ expiredOn: today, needsReview: true, needsReviewReason: reason })
          .where(eq(s.id, e.id));
        await tx.insert(externalScholarshipChecks).values({
          scholarshipId: e.id,
          method: "expiry_job",
          result: "expired",
          note: reason,
          actor: "npm run data:scholarships -- expire",
        });
      });
      ctx.counters.updated++;
    }
    for (const e of stale) {
      await ctx.db
        .update(s)
        .set({
          needsReview: true,
          needsReviewReason: `Recorded availability is older than ${RECORDED_CLAIM_DAYS} days and no dated deadline bounds it. Read the provider's page again.`,
        })
        .where(eq(s.id, e.id));
      ctx.counters.updated++;
    }
  }
  for (const e of expired) ctx.log(`  expired ${e.slug} (${e.deadline})`);
  for (const e of stale) ctx.log(`  stale   ${e.slug}`);
  return {
    mode: "expire",
    today,
    expired: expired.map((e) => e.slug),
    stale: stale.map((e) => e.slug),
    dryRun: ctx.dryRun,
  };
}

export async function runScholarshipsJob(
  ctx: RunContext,
  opts: { mode: ScholarshipJobMode; limit?: number; slug?: string; publish?: boolean },
): Promise<Record<string, unknown>> {
  if (opts.mode === "reverify") return reverifyScholarships(ctx, opts);
  if (opts.mode === "expire") return expireScholarships(ctx);
  return loadScholarshipSeed(ctx, SCHOLARSHIP_SEED, { publish: opts.publish });
}
