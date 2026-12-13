import { and, eq, inArray, isNull, lt, lte, ne, or } from "drizzle-orm";
import {
  legalOpportunities,
  opportunityCandidates,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
} from "@/db/schema";
import type { AutoCheckResult, FetchStatus, VerificationResult } from "@/db/schema/opportunities";
import type { Database } from "@/lib/db/client";
import { politeFetch, type FetchFailure, type FetchResult, type FetchSuccess } from "@/ingest/http";
import {
  DEFAULT_VERIFICATION_WINDOW_DAYS,
  FAILURE_FLAG_THRESHOLD,
  addDays,
} from "@/lib/opportunities/availability";
import {
  dedupeKey,
  findDuplicates,
  hostOf,
  isNeverAutoFetchHost,
} from "@/lib/opportunities/normalize";
import { excerptStillPresent, extractLeads, pageTitle, type Lead } from "./extract";

/*
 * Discovery and re-verification. Both only ever:
 *  - create opportunity_candidates (discovery), or
 *  - record opportunity_verifications, bump check counters and set the "last automatic check"
 *    fields (re-verification).
 * Neither creates, verifies, closes, publishes or unpublishes a listing. Sources whose
 * automated access is "disallowed" or "unknown", and every LSAC page, are skipped.
 */

export type Fetcher = (url: string) => Promise<FetchResult>;

export const defaultFetcher: Fetcher = (url) =>
  politeFetch(url, {
    respectRobots: true,
    accept: /html|xml|text\/plain/i,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 5 * 1024 * 1024,
    minHostIntervalMs: 2_000,
  });

type Log = (msg: string) => void;

export function fetchStatusOf(f: FetchFailure): FetchStatus {
  if (f.code === "robots_disallowed") return "blocked_robots";
  if (f.status === 404 || f.status === 410) return "not_found";
  if (f.status === 401 || f.status === 403 || f.status === 429) return "blocked";
  return "error";
}

export function verificationResultOf(f: FetchFailure): VerificationResult {
  const s = fetchStatusOf(f);
  if (s === "not_found") return "not_found";
  if (s === "blocked" || s === "blocked_robots") return "blocked";
  return "fetch_failed";
}

// ── discover ────────────────────────────────────────────────────────────────

export type DiscoverSummary = {
  sourcesChecked: number;
  sourcesFailed: number;
  sourcesSkipped: { id: string; url: string; reason: string }[];
  leadsFound: number;
  candidatesCreated: number;
  duplicatesSkipped: number;
  candidatesFetchChecked: number;
};

type Source = typeof opportunitySources.$inferSelect;
type Known = {
  id: string;
  organization: string | null;
  title: string | null;
  dedupeKey: string | null;
  urls: (string | null | undefined)[];
};
type DiscoverOptions = {
  fetcher?: Fetcher;
  sourceId?: string;
  limit?: number;
  dryRun?: boolean;
  log?: Log;
  onFetchError?: (f: FetchFailure) => Promise<void>;
};

/** " (HTTP 404)" when the failure carries an HTTP status, else "". */
function httpSuffix(status: number | null): string {
  return status ? ` (HTTP ${status})` : "";
}

/** Why a registry source is not fetched automatically, or null when it may be. */
function sourceSkipReason(s: Source): string | null {
  if (s.automatedAccess !== "allowed") return `automated access ${s.automatedAccess}`;
  if (isNeverAutoFetchHost(s.url)) return "LSAC pages are manual-only";
  return null;
}

async function recordSourceFailure(
  db: Database,
  s: Source,
  res: FetchFailure,
  opts: DiscoverOptions,
  now: Date,
) {
  if (opts.onFetchError) await opts.onFetchError(res);
  if (!opts.dryRun)
    await db
      .update(opportunitySources)
      .set({
        lastCheckedAt: now,
        lastFailureAt: now,
        lastFailureReason: `${res.code}${httpSuffix(res.status)}: ${res.message}`.slice(0, 500),
        consecutiveFailures: s.consecutiveFailures + 1,
        updatedAt: now,
      })
      .where(eq(opportunitySources.id, s.id));
}

/** A known listing or candidate matches by key or URL (a similar title alone does not count). */
function isStrongDuplicate(
  proposal: { organization: string; title: string; url: string },
  knownListings: Known[],
  knownCandidates: Known[],
): boolean {
  const strong = (m: { reason: string }[]) => m.some((x) => x.reason !== "similar_title");
  return (
    strong(findDuplicates(proposal, knownListings)) ||
    strong(findDuplicates(proposal, knownCandidates))
  );
}

/** Insert one discovery candidate and its "created" review action. Returns the new id. */
function createDiscoveryCandidate(
  db: Database,
  s: Source,
  res: FetchSuccess,
  lead: Lead,
  key: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [c] = await tx
      .insert(opportunityCandidates)
      .values({
        origin: "discovery",
        status: "new",
        sourceId: s.id,
        organization: s.organization,
        title: lead.title,
        url: lead.url,
        proposed: {
          foundOn: res.finalUrl,
          linkText: lead.title,
          sourceAuthority: s.authorityLevel,
        },
        dedupeKey: key,
        evidenceExcerpt: lead.context || null,
        fetchStatus: lead.url === res.finalUrl ? "ok" : null,
        httpStatus: lead.url === res.finalUrl ? res.status : null,
        checkedAt: lead.url === res.finalUrl ? res.retrievedAt : null,
      })
      .returning({ id: opportunityCandidates.id });
    await tx.insert(opportunityReviewActions).values({
      candidateId: c!.id,
      actorId: null,
      action: "candidate_created",
      toStatus: "new",
      note: `Found by registry discovery on ${res.finalUrl}`,
    });
    return c!.id;
  });
}

/** Turn a fetched registry page's leads into candidates, one at a time, skipping duplicates. */
async function proposeLeads(
  db: Database,
  s: Source,
  res: FetchSuccess,
  ctx: {
    dryRun: boolean | undefined;
    summary: DiscoverSummary;
    knownListings: Known[];
    knownCandidates: Known[];
  },
) {
  const { summary, knownListings, knownCandidates } = ctx;
  const html = res.body.toString("utf8");
  const leads = extractLeads(html, res.finalUrl);
  // The registry page itself is also a lead (many programs live on one page).
  const self = { title: pageTitle(html) ?? s.name, url: res.finalUrl, context: s.name };
  for (const lead of [self, ...leads]) {
    summary.leadsFound++;
    const proposal = { organization: s.organization, title: lead.title, url: lead.url };
    if (isStrongDuplicate(proposal, knownListings, knownCandidates)) {
      summary.duplicatesSkipped++;
      continue;
    }
    const key = dedupeKey(proposal);
    if (ctx.dryRun) {
      summary.candidatesCreated++;
      knownCandidates.push({ id: "dry", ...proposal, dedupeKey: key, urls: [lead.url] });
      continue;
    }
    const id = await createDiscoveryCandidate(db, s, res, lead, key);
    knownCandidates.push({ id, ...proposal, dedupeKey: key, urls: [lead.url] });
    summary.candidatesCreated++;
  }
}

/** Check unfetched open candidates that live on an allowed registry host (politely, robots). */
async function checkUnfetchedCandidates(
  db: Database,
  fetcher: Fetcher,
  allowedHosts: Set<string>,
  limit: number | undefined,
  summary: DiscoverSummary,
) {
  const unchecked = await db
    .select({ id: opportunityCandidates.id, url: opportunityCandidates.url })
    .from(opportunityCandidates)
    .where(
      and(
        isNull(opportunityCandidates.fetchStatus),
        inArray(opportunityCandidates.status, ["new", "in_review", "needs_info"]),
      ),
    )
    .limit(200);
  const cap = limit ?? 50;
  for (const c of unchecked) {
    if (summary.candidatesFetchChecked >= cap) break;
    const host = hostOf(c.url);
    if (!allowedHosts.has(host) || isNeverAutoFetchHost(c.url)) continue;
    summary.candidatesFetchChecked++;
    const res = await fetcher(c.url);
    // A 200 response with a non-HTML body (a PDF application form) is still a live page.
    const reachable = res.ok || (res.code === "content_type" && !!res.status && res.status < 300);
    await db
      .update(opportunityCandidates)
      .set(
        reachable
          ? {
              fetchStatus: "ok",
              httpStatus: res.status,
              checkedAt: res.ok ? res.retrievedAt : new Date(),
              updatedAt: new Date(),
            }
          : {
              fetchStatus: fetchStatusOf(res as FetchFailure),
              httpStatus: res.status,
              checkedAt: new Date(),
              updatedAt: new Date(),
            },
      )
      .where(eq(opportunityCandidates.id, c.id));
  }
}

export async function discoverFromRegistry(
  db: Database,
  opts: DiscoverOptions = {},
): Promise<DiscoverSummary> {
  const fetcher = opts.fetcher ?? defaultFetcher;
  const log = opts.log ?? (() => undefined);
  const sources = await db
    .select()
    .from(opportunitySources)
    .where(
      and(
        eq(opportunitySources.active, true),
        opts.sourceId ? eq(opportunitySources.id, opts.sourceId) : undefined,
      ),
    );
  const summary: DiscoverSummary = {
    sourcesChecked: 0,
    sourcesFailed: 0,
    sourcesSkipped: [],
    leadsFound: 0,
    candidatesCreated: 0,
    duplicatesSkipped: 0,
    candidatesFetchChecked: 0,
  };

  const [listings, candidates] = await Promise.all([
    db
      .select({
        id: legalOpportunities.id,
        organization: legalOpportunities.organization,
        title: legalOpportunities.title,
        dedupeKey: legalOpportunities.dedupeKey,
        applicationUrl: legalOpportunities.applicationUrl,
        sourceUrl: legalOpportunities.sourceUrl,
      })
      .from(legalOpportunities),
    db
      .select({
        id: opportunityCandidates.id,
        organization: opportunityCandidates.organization,
        title: opportunityCandidates.title,
        dedupeKey: opportunityCandidates.dedupeKey,
        url: opportunityCandidates.url,
      })
      .from(opportunityCandidates),
  ]);
  const knownListings = listings.map((l) => ({ ...l, urls: [l.applicationUrl, l.sourceUrl] }));
  const knownCandidates = candidates.map((c) => ({ ...c, urls: [c.url] }));
  const allowedHosts = new Set<string>();

  for (const s of sources) {
    const skip = sourceSkipReason(s);
    if (skip) {
      summary.sourcesSkipped.push({ id: s.id, url: s.url, reason: skip });
      continue;
    }
    if (opts.limit !== undefined && summary.sourcesChecked >= opts.limit) break;
    allowedHosts.add(hostOf(s.url));
    summary.sourcesChecked++;
    log(`  · ${s.organization}: ${s.url}`);
    const res = await fetcher(s.url);
    const now = new Date();
    if (!res.ok) {
      summary.sourcesFailed++;
      log(`    ! ${res.code}: ${res.message}`);
      await recordSourceFailure(db, s, res, opts, now);
      continue;
    }
    if (!opts.dryRun)
      await db
        .update(opportunitySources)
        .set({ lastCheckedAt: now, lastSuccessAt: now, consecutiveFailures: 0, updatedAt: now })
        .where(eq(opportunitySources.id, s.id));
    await proposeLeads(db, s, res, {
      dryRun: opts.dryRun,
      summary,
      knownListings,
      knownCandidates,
    });
  }

  if (!opts.dryRun && allowedHosts.size) {
    await checkUnfetchedCandidates(db, fetcher, allowedHosts, opts.limit, summary);
  }
  return summary;
}

// ── reverify ────────────────────────────────────────────────────────────────

export type ReverifySummary = {
  due: number;
  checked: number;
  confirmed: number;
  failed: number;
  flaggedForReview: number;
  skippedManualOnly: number;
};

/** The verification result and note for one automated re-check. */
function reverifyOutcome(
  res: FetchResult,
  evidenceExcerpt: string | null,
): { result: VerificationResult; note: string } {
  if (res.ok) {
    const present = excerptStillPresent(res.body.toString("utf8"), evidenceExcerpt);
    return {
      result: present ? "confirmed" : "changed",
      note: present
        ? "Automated fetch: page reachable. Details were not re-read by a person."
        : "Automated fetch: the recorded evidence excerpt no longer appears on the page.",
    };
  }
  return {
    result: verificationResultOf(res),
    note: `Automated fetch failed: ${res.code}${httpSuffix(res.status)}.`,
  };
}

/**
 * Record one automated re-check. Only counters, the schedule and the "last automatic check"
 * record change. Availability, verification (last_verified_at) and publication never do.
 */
function recordReverification(
  db: Database,
  c: {
    opportunityId: string;
    httpStatus: number | null;
    result: VerificationResult;
    note: string;
    previousFailures: number;
    failures: number;
    flagged: boolean;
    nextCheckDue: string;
  },
) {
  const { result, note, failures } = c;
  const flagNote = c.flagged
    ? ` ${failures} problem checks in a row: flagged for human review.`
    : "";
  return db.transaction(async (tx) => {
    await tx.insert(opportunityVerifications).values({
      opportunityId: c.opportunityId,
      method: "automated_fetch",
      httpStatus: c.httpStatus,
      result,
      note,
      actorId: null,
    });
    await tx
      .update(legalOpportunities)
      .set({
        consecutiveCheckFailures: failures,
        lastAutoCheckAt: new Date(),
        lastAutoCheckResult: result as AutoCheckResult,
        nextCheckDue: c.nextCheckDue,
        updatedAt: new Date(),
      })
      .where(eq(legalOpportunities.id, c.opportunityId));
    await tx.insert(opportunityReviewActions).values({
      opportunityId: c.opportunityId,
      actorId: null,
      action: "reverified",
      note: `${note}${flagNote}`,
      diff: { result, consecutiveCheckFailures: { from: c.previousFailures, to: failures } },
    });
  });
}

/**
 * Re-check published listings that are due. A failed or changed check is recorded and counted;
 * it never changes availability, verification or publication — at FAILURE_FLAG_THRESHOLD
 * consecutive failures the listing appears in the admin queue for a person to decide.
 */
/** Sources that do not allow automated access, and never-auto-fetch hosts, are checked by hand. */
function isManualOnly(access: string | null, url: string, sourceUrl: string): boolean {
  return access !== "allowed" || isNeverAutoFetchHost(url) || isNeverAutoFetchHost(sourceUrl);
}

/** A confirmed listing waits the full window; anything else is retried within a week. */
function recheckAfterDays(result: string, window: number): number {
  return result === "confirmed" ? window : Math.min(7, window);
}

export async function reverifyDue(
  db: Database,
  opts: { fetcher?: Fetcher; today: string; limit?: number; dryRun?: boolean; log?: Log },
): Promise<ReverifySummary> {
  const fetcher = opts.fetcher ?? defaultFetcher;
  const log = opts.log ?? (() => undefined);
  const due = await db
    .select({
      id: legalOpportunities.id,
      slug: legalOpportunities.slug,
      applicationUrl: legalOpportunities.applicationUrl,
      sourceUrl: legalOpportunities.sourceUrl,
      evidenceExcerpt: legalOpportunities.evidenceExcerpt,
      failures: legalOpportunities.consecutiveCheckFailures,
      access: opportunitySources.automatedAccess,
      sourceActive: opportunitySources.active,
      windowDays: opportunitySources.verificationFrequencyDays,
    })
    .from(legalOpportunities)
    .leftJoin(opportunitySources, eq(opportunitySources.id, legalOpportunities.sourceId))
    .where(
      and(
        eq(legalOpportunities.publicationStatus, "published"),
        or(
          isNull(legalOpportunities.nextCheckDue),
          lte(legalOpportunities.nextCheckDue, opts.today),
        ),
      ),
    )
    .limit(opts.limit ?? 200);
  const summary: ReverifySummary = {
    due: due.length,
    checked: 0,
    confirmed: 0,
    failed: 0,
    flaggedForReview: 0,
    skippedManualOnly: 0,
  };
  for (const o of due) {
    const url = o.applicationUrl ?? o.sourceUrl;
    if (isManualOnly(o.access, url, o.sourceUrl)) {
      summary.skippedManualOnly++;
      continue;
    }
    summary.checked++;
    const res = await fetcher(url);
    const { result, note } = reverifyOutcome(res, o.evidenceExcerpt);
    const window = o.windowDays ?? DEFAULT_VERIFICATION_WINDOW_DAYS;
    const failures = result === "confirmed" ? 0 : o.failures + 1;
    if (result === "confirmed") summary.confirmed++;
    else summary.failed++;
    const flagged = failures >= FAILURE_FLAG_THRESHOLD;
    if (flagged) summary.flaggedForReview++;
    log(`  · ${o.slug}: ${result}${flagged ? " (flagged for review)" : ""}`);
    if (opts.dryRun) continue;
    await recordReverification(db, {
      opportunityId: o.id,
      httpStatus: res.status,
      result,
      note,
      previousFailures: o.failures,
      failures,
      flagged,
      nextCheckDue: addDays(opts.today, recheckAfterDays(result, window)),
    });
  }
  return summary;
}

// ── expire ──────────────────────────────────────────────────────────────────

export type ExpireSummary = { due: number; expired: number; recurring: number };

/**
 * Close listings whose fixed deadline has passed (date-only: `deadline < today`; the deadline
 * day itself is still open). Each one gets availability 'closed', `expired_at`, and an
 * append-only 'expired' review action naming the deadline. Publication never changes: the page
 * stays reachable and labelled, and a recurring program is then shown as between cycles.
 * Idempotent: a listing already closed is not touched again. Safe to run daily from a scheduler.
 */
export async function expireListings(
  db: Database,
  opts: { today: string; dryRun?: boolean; log?: Log },
): Promise<ExpireSummary> {
  const log = opts.log ?? (() => undefined);
  const due = await db
    .select({
      id: legalOpportunities.id,
      slug: legalOpportunities.slug,
      deadline: legalOpportunities.deadline,
      cycle: legalOpportunities.cycle,
      recurrence: legalOpportunities.recurrence,
      availability: legalOpportunities.availability,
    })
    .from(legalOpportunities)
    .where(
      and(
        eq(legalOpportunities.deadlineKind, "fixed"),
        lt(legalOpportunities.deadline, opts.today),
        ne(legalOpportunities.availability, "closed"),
        ne(legalOpportunities.publicationStatus, "archived"),
      ),
    );
  const summary: ExpireSummary = { due: due.length, expired: 0, recurring: 0 };
  for (const o of due) {
    const recurring = o.recurrence === "recurring";
    log(`  · ${o.slug}: deadline ${o.deadline} passed${recurring ? " (recurring program)" : ""}`);
    if (opts.dryRun) continue;
    const cycle = o.cycle ? ` for ${o.cycle}` : "";
    await db.transaction(async (tx) => {
      const rows = await tx
        .update(legalOpportunities)
        .set({ availability: "closed", expiredAt: new Date(), updatedAt: new Date() })
        .where(and(eq(legalOpportunities.id, o.id), ne(legalOpportunities.availability, "closed")))
        .returning({ id: legalOpportunities.id });
      if (!rows.length) return;
      await tx.insert(opportunityReviewActions).values({
        opportunityId: o.id,
        actorId: null,
        action: "expired",
        fromStatus: o.availability,
        toStatus: "closed",
        note: `Automated expiration: the published deadline${cycle} (${o.deadline}) passed before ${opts.today}.${
          recurring
            ? " Recurring program: shown as between cycles until a person verifies the next one."
            : ""
        }`,
        diff: { availability: { from: o.availability, to: "closed" }, deadline: o.deadline },
      });
      summary.expired++;
      if (recurring) summary.recurring++;
    });
  }
  return summary;
}
