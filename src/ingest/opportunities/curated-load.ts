import { promises as fs } from "node:fs";
import path from "node:path";
import { eq, inArray, or, sql } from "drizzle-orm";
import {
  adminAuditLog,
  legalOpportunities,
  legalOpportunityPracticeAreas,
  opportunityCandidates,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
  practiceAreas,
} from "@/db/schema";
import type { Database } from "@/lib/db/client";
import { politeFetch } from "@/ingest/http";
import { addDays, deadlinePassed } from "@/lib/opportunities/availability";
import {
  curatedProblems,
  type CuratedFile,
  type CuratedListing,
} from "@/lib/opportunities/curated";
import { fieldDiff } from "@/lib/opportunities/diff";
import { dedupeKey, programKey, slugify, urlKey } from "@/lib/opportunities/normalize";
import { excerptStillPresent } from "./extract";

/** Versioned curated files live next to this module. */
export const CURATED_DIR = path.join(process.cwd(), "src/ingest/opportunities/curated");

export type CuratedFileRead = { path: string; data: CuratedFile | null; problems: string[] };

/** Read and validate curated files (every *.json in CURATED_DIR, sorted, unless paths given). */
export async function readCuratedFiles(paths?: string[]): Promise<CuratedFileRead[]> {
  const list =
    paths ??
    (await fs.readdir(CURATED_DIR))
      .filter((f) => f.endsWith(".json"))
      .sort((a, b) => a.localeCompare(b))
      .map((f) => path.join(CURATED_DIR, f));
  const out: CuratedFileRead[] = [];
  for (const p of list) {
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(p, "utf8"));
    } catch (err) {
      out.push({ path: p, data: null, problems: [`not valid JSON: ${(err as Error).message}`] });
      continue;
    }
    const { ok, problems } = curatedProblems(raw);
    out.push({ path: p, data: ok, problems });
  }
  return out;
}

export type ExcerptCheck =
  { ok: true; status: number; finalUrl: string; retrievedAt: Date } | { ok: false; reason: string };

/**
 * Whether the listing's evidence excerpt is on its official page. Uses the local page cache when
 * fresh, else fetches politely with robots.txt respected. A blocked or failed fetch is a failed
 * check (the listing then goes to review, never live).
 */
export async function excerptCheck(
  l: Pick<CuratedListing, "sourceUrl" | "evidenceExcerpt">,
  fetcher: typeof politeFetch = politeFetch,
): Promise<ExcerptCheck> {
  const res = await fetcher(l.sourceUrl, {
    respectRobots: true,
    accept: /html|xml|text\/plain/i,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 5 * 1024 * 1024,
    minHostIntervalMs: 2_000,
    cache: true,
  });
  if (!res.ok) {
    const http = res.status ? ` (HTTP ${res.status})` : "";
    return { ok: false, reason: `fetch failed: ${res.code}${http}` };
  }
  if (!excerptStillPresent(res.body.toString("utf8"), l.evidenceExcerpt))
    return { ok: false, reason: "evidence excerpt not found on the page" };
  return { ok: true, status: res.status, finalUrl: res.finalUrl, retrievedAt: res.retrievedAt };
}

// ── loading into the pipeline ───────────────────────────────────────────────

/** Every note this loader writes starts with this, so the delegated review is attributable. */
export const DELEGATED_NOTE = "[Claude (AI assistant) - delegated review for the site owner]";

export type CuratedLoadSummary = {
  files: number;
  invalidFiles: number;
  sourcesAdded: number;
  listings: number;
  created: number;
  published: number;
  alreadyPresent: number;
  duplicatesInFiles: number;
  sentToReview: number;
};

type LoadOptions = {
  paths?: string[];
  /** Publish verified listings (an administrator's decision, made by the operator). */
  publish: boolean;
  dryRun?: boolean;
  /** The administrator the review is recorded for, when one exists in this database. */
  actorId: string | null;
  today: string;
  log?: (msg: string) => void;
  fetcher?: typeof politeFetch;
  onProblem?: (message: string) => Promise<void>;
};

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function uniqueSlug(tx: Tx, base: string): Promise<string> {
  const taken = await tx
    .select({ slug: legalOpportunities.slug })
    .from(legalOpportunities)
    .where(
      or(eq(legalOpportunities.slug, base), sql`${legalOpportunities.slug} like ${base + "-%"}`),
    );
  const set = new Set(taken.map((t) => t.slug));
  if (!set.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!set.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/** The listing columns for a curated entry (the same shape the review form writes). */
export function curatedListingColumns(
  l: CuratedListing,
  source: { id: string; authority: number },
) {
  return {
    organization: l.organization,
    title: l.title,
    description: l.description,
    category: l.category,
    employerType: l.employerType,
    city: l.city,
    state: l.state,
    country: l.country,
    workMode: l.workMode,
    compensation: l.compensation,
    compensationText: l.compensationText,
    terms: [...new Set(l.terms)],
    commitment: l.commitment,
    eligibilityText: l.eligibilityText,
    classYears: [...new Set(l.classYears)],
    undergradEligible: l.undergradEligible,
    majorRequirements: l.majorRequirements,
    experienceRequirements: l.experienceRequirements,
    deadline: l.deadlineKind === "fixed" ? l.deadline : null,
    deadlineKind: l.deadlineKind,
    deadlineText: l.deadlineText,
    cycle: l.cycle,
    recurrence: l.recurrence,
    applicationUrl: l.applicationUrl,
    sourceUrl: l.sourceUrl,
    sourceId: source.id,
    sourceAuthority: source.authority,
    evidenceExcerpt: l.evidenceExcerpt,
    availability: l.availability,
    dedupeKey: dedupeKey({
      organization: l.organization,
      title: l.title,
      url: l.applicationUrl ?? l.sourceUrl,
      cycle: l.cycle,
    }),
  };
}

/** Insert curated sources whose URL (by urlKey) is not registered yet. Returns url key → source. */
async function ensureSources(
  db: Database,
  file: CuratedFile,
  opts: Pick<LoadOptions, "dryRun" | "actorId">,
  summary: CuratedLoadSummary,
) {
  const existing = await db
    .select({
      id: opportunitySources.id,
      url: opportunitySources.url,
      authority: opportunitySources.authorityLevel,
      windowDays: opportunitySources.verificationFrequencyDays,
    })
    .from(opportunitySources);
  const byKey = new Map(existing.map((s) => [urlKey(s.url), s]));
  for (const s of file.sources) {
    if (byKey.has(urlKey(s.url))) continue;
    summary.sourcesAdded++;
    if (opts.dryRun) {
      byKey.set(urlKey(s.url), {
        id: "dry-run",
        url: s.url,
        authority: s.authorityLevel,
        windowDays: s.verificationFrequencyDays,
      });
      continue;
    }
    const [row] = await db
      .insert(opportunitySources)
      .values({
        organization: s.organization,
        name: s.name,
        url: s.url,
        sourceType: s.sourceType,
        authorityLevel: s.authorityLevel,
        automatedAccess: s.automatedAccess,
        termsNote: s.termsNote,
        verificationFrequencyDays: s.verificationFrequencyDays,
        notes: `${DELEGATED_NOTE} Added from curated batch ${file.batch}. Checked ${s.checked}`,
        createdBy: opts.actorId,
      })
      .onConflictDoNothing({ target: opportunitySources.url })
      .returning({
        id: opportunitySources.id,
        url: opportunitySources.url,
        authority: opportunitySources.authorityLevel,
        windowDays: opportunitySources.verificationFrequencyDays,
      });
    if (row) byKey.set(urlKey(row.url), row);
  }
  return byKey;
}

/** A curated entry that could not be confirmed becomes a candidate for a person, never a listing. */
async function sendToReview(
  db: Database,
  l: CuratedListing,
  ctx: {
    batch: string;
    sourceId: string | null;
    key: string;
    reason: string;
    actorId: string | null;
  },
) {
  await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(opportunityCandidates)
      .values({
        origin: "admin_entry",
        status: "needs_info",
        sourceId: ctx.sourceId,
        organization: l.organization,
        title: l.title,
        url: l.applicationUrl ?? l.sourceUrl,
        proposed: { ...l, curatedBatch: ctx.batch },
        dedupeKey: ctx.key,
        evidenceExcerpt: l.evidenceExcerpt,
        reviewerId: ctx.actorId,
        reviewerNote: `${DELEGATED_NOTE} Not published: ${ctx.reason}. A person must re-read the official page.`,
      })
      .returning({ id: opportunityCandidates.id });
    await tx.insert(opportunityReviewActions).values([
      {
        candidateId: c!.id,
        actorId: ctx.actorId,
        action: "candidate_created",
        toStatus: "new",
        note: `${DELEGATED_NOTE} Entered from curated batch ${ctx.batch} (read ${l.readOn}).`,
      },
      {
        candidateId: c!.id,
        actorId: ctx.actorId,
        action: "needs_info",
        fromStatus: "new",
        toStatus: "needs_info",
        note: `${DELEGATED_NOTE} ${ctx.reason}.`,
      },
    ]);
  });
}

/** Create the candidate, verified listing, verification and (optionally) publication. */
async function createVerifiedListing(
  db: Database,
  l: CuratedListing,
  ctx: {
    batch: string;
    source: { id: string; authority: number; windowDays: number };
    check: Extract<ExcerptCheck, { ok: true }>;
    areaIds: string[];
    publish: boolean;
    actorId: string | null;
    today: string;
  },
): Promise<{ published: boolean }> {
  const cols = curatedListingColumns(l, ctx.source);
  const readAt = new Date(l.fetch.retrievedAt);
  const publish = ctx.publish && !deadlinePassed(cols, ctx.today);
  await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(opportunityCandidates)
      .values({
        origin: "admin_entry",
        status: "new",
        sourceId: ctx.source.id,
        organization: l.organization,
        title: l.title,
        url: l.applicationUrl ?? l.sourceUrl,
        proposed: { curatedBatch: ctx.batch, sourceUrl: l.sourceUrl },
        dedupeKey: cols.dedupeKey,
        fetchStatus: "ok",
        httpStatus: ctx.check.status,
        checkedAt: ctx.check.retrievedAt,
        evidenceExcerpt: l.evidenceExcerpt,
      })
      .returning({ id: opportunityCandidates.id });
    await tx.insert(opportunityReviewActions).values({
      candidateId: c!.id,
      actorId: ctx.actorId,
      action: "candidate_created",
      toStatus: "new",
      note: `${DELEGATED_NOTE} Entered from curated batch ${ctx.batch}: ${l.sourceUrl}`,
    });
    const slug = await uniqueSlug(tx, slugify(l.organization, l.title));
    const [o] = await tx
      .insert(legalOpportunities)
      .values({
        ...cols,
        slug,
        retrievedAt: readAt,
        lastVerifiedAt: readAt,
        verifiedBy: ctx.actorId,
        verificationStatus: "verified",
        publicationStatus: publish ? "published" : "in_review",
        publishedAt: publish ? new Date() : null,
        publishedBy: publish ? ctx.actorId : null,
        nextCheckDue: publish ? addDays(ctx.today, ctx.source.windowDays) : null,
        createdBy: ctx.actorId,
      })
      .returning({ id: legalOpportunities.id });
    if (ctx.areaIds.length)
      await tx
        .insert(legalOpportunityPracticeAreas)
        .values(ctx.areaIds.map((a) => ({ opportunityId: o!.id, practiceAreaId: a })));
    await tx
      .update(opportunityCandidates)
      .set({
        status: "approved",
        opportunityId: o!.id,
        reviewerId: ctx.actorId,
        updatedAt: new Date(),
      })
      .where(eq(opportunityCandidates.id, c!.id));
    await tx.insert(opportunityReviewActions).values({
      actorId: ctx.actorId,
      action: "approved",
      candidateId: c!.id,
      opportunityId: o!.id,
      fromStatus: "new",
      toStatus: "approved",
      note: `${DELEGATED_NOTE} ${l.reviewNote}`,
      diff: fieldDiff(null, { ...cols, practiceAreaIds: ctx.areaIds }),
    });
    await tx.insert(opportunityVerifications).values({
      opportunityId: o!.id,
      checkedAt: readAt,
      method: "manual",
      httpStatus: l.fetch.httpStatus,
      result: "confirmed",
      note: `${DELEGATED_NOTE} Read the official page on ${l.readOn} (HTTP ${l.fetch.httpStatus}, ${l.fetch.finalUrl}). ${l.reviewNote}`.slice(
        0,
        2000,
      ),
      actorId: ctx.actorId,
    });
    await tx.insert(opportunityReviewActions).values({
      actorId: ctx.actorId,
      action: "verified",
      opportunityId: o!.id,
      fromStatus: "pending_review",
      toStatus: "verified",
      note: `${DELEGATED_NOTE} Read the official page on ${l.readOn}; evidence excerpt re-found on the page at load time.`,
    });
    await tx.insert(adminAuditLog).values({
      adminId: ctx.actorId,
      action: "opportunity.create",
      entityTable: "legal_opportunities",
      entityId: o!.id,
      details: { candidateId: c!.id, verified: true, curatedBatch: ctx.batch, delegated: true },
    });
    if (publish) {
      await tx.insert(opportunityReviewActions).values({
        actorId: ctx.actorId,
        action: "published",
        opportunityId: o!.id,
        fromStatus: "in_review",
        toStatus: "published",
        note: `${DELEGATED_NOTE} Published on the site owner's instruction (curated batch ${ctx.batch}).`,
      });
      await tx.insert(adminAuditLog).values({
        adminId: ctx.actorId,
        action: "opportunity.publish",
        entityTable: "legal_opportunities",
        entityId: o!.id,
        details: { from: "in_review", curatedBatch: ctx.batch, delegated: true },
      });
    }
  });
  return { published: publish };
}

/** What loading one listing reads and updates: the known listings, the queue and the counts. */
type LoadState = {
  db: Database;
  opts: LoadOptions;
  log: (msg: string) => void;
  summary: CuratedLoadSummary;
  /** Dedupe keys of listings already stored. */
  knownKeys: Set<string | null>;
  /** Organization, title and cycle of listings already stored. */
  knownPrograms: Set<string>;
  /** Dedupe keys already waiting as candidates. */
  queued: Set<string | null>;
  areaBySlug: Map<string, string>;
  /** Programs read earlier in these files. */
  seen: Set<string>;
};

type LoadedSource =
  Awaited<ReturnType<typeof ensureSources>> extends Map<string, infer S> ? S : never;

async function reportInvalidFile(st: LoadState, f: CuratedFileRead): Promise<void> {
  st.summary.invalidFiles++;
  for (const p of f.problems) {
    st.log(`  ! ${path.basename(f.path)}: ${p}`);
    await st.opts.onProblem?.(`${path.basename(f.path)}: ${p}`);
  }
}

/** Whether the program was read earlier in the files, is stored already or is queued. */
function alreadyHandled(st: LoadState, key: string, pkey: string): boolean {
  if (st.seen.has(pkey)) {
    st.summary.duplicatesInFiles++;
    return true;
  }
  st.seen.add(pkey);
  if (st.knownKeys.has(key) || st.knownPrograms.has(pkey) || st.queued.has(key)) {
    st.summary.alreadyPresent++;
    return true;
  }
  return false;
}

/** Why a listing goes to a person instead of being created: a failed check or a passed deadline. */
function reviewReason(l: CuratedListing, check: ExcerptCheck, today: string): string | null {
  if (!check.ok) return check.reason;
  if (deadlinePassed({ deadlineKind: l.deadlineKind, deadline: l.deadline }, today))
    return `the published deadline (${l.deadline}) passed before loading`;
  return null;
}

/** Check one listing again on its page, then create it or send it to review. */
async function loadListing(
  st: LoadState,
  file: CuratedFile,
  sources: Map<string, LoadedSource>,
  l: CuratedListing,
): Promise<void> {
  const { db, opts, summary } = st;
  summary.listings++;
  const source = sources.get(urlKey(l.sourceUrl))!;
  const key = curatedListingColumns(l, { id: source.id, authority: source.authority }).dedupeKey;
  const pkey = programKey(l);
  if (alreadyHandled(st, key, pkey)) return;
  const check = await excerptCheck(l, opts.fetcher);
  const reason = reviewReason(l, check, opts.today);
  if (reason) {
    summary.sentToReview++;
    st.log(`    ? ${l.organization} — ${l.title}: ${reason}`);
    if (!opts.dryRun)
      await sendToReview(db, l, {
        batch: file.batch,
        sourceId: source.id === "dry-run" ? null : source.id,
        key,
        reason,
        actorId: opts.actorId,
      });
    st.queued.add(key);
    return;
  }
  summary.created++;
  if (opts.dryRun) {
    if (opts.publish) summary.published++;
    return;
  }
  const areaIds = l.practiceAreas
    .map((s) => st.areaBySlug.get(s))
    .filter((id): id is string => !!id);
  const { published } = await createVerifiedListing(db, l, {
    batch: file.batch,
    source,
    check: check as Extract<ExcerptCheck, { ok: true }>,
    areaIds,
    publish: opts.publish,
    actorId: opts.actorId,
    today: opts.today,
  });
  if (published) summary.published++;
  st.knownKeys.add(key);
  st.knownPrograms.add(pkey);
}

/**
 * Load curated files through the review pipeline. Idempotent: an entry whose organization,
 * title and cycle (or dedupe key) already match a listing is skipped, and an entry already
 * waiting as a candidate is not queued twice. Each entry's evidence excerpt is looked for again
 * on the official page; an entry that fails (blocked, gone, changed, deadline passed) becomes a
 * `needs_info` candidate for a person and is never published. Sources are insert-only.
 */
export async function loadCurated(db: Database, opts: LoadOptions): Promise<CuratedLoadSummary> {
  const log = opts.log ?? (() => undefined);
  const files = await readCuratedFiles(opts.paths);
  const summary: CuratedLoadSummary = {
    files: files.length,
    invalidFiles: 0,
    sourcesAdded: 0,
    listings: 0,
    created: 0,
    published: 0,
    alreadyPresent: 0,
    duplicatesInFiles: 0,
    sentToReview: 0,
  };
  const [listings, candidates, areas] = await Promise.all([
    db
      .select({
        organization: legalOpportunities.organization,
        title: legalOpportunities.title,
        cycle: legalOpportunities.cycle,
        dedupeKey: legalOpportunities.dedupeKey,
      })
      .from(legalOpportunities),
    db
      .select({ dedupeKey: opportunityCandidates.dedupeKey })
      .from(opportunityCandidates)
      .where(inArray(opportunityCandidates.status, ["new", "in_review", "needs_info"])),
    db
      .select({ id: practiceAreas.id, slug: practiceAreas.slug })
      .from(practiceAreas)
      .where(eq(practiceAreas.status, "active")),
  ]);
  const st: LoadState = {
    db,
    opts,
    log,
    summary,
    knownKeys: new Set(listings.map((l) => l.dedupeKey)),
    knownPrograms: new Set(listings.map((l) => programKey(l))),
    queued: new Set(candidates.map((c) => c.dedupeKey).filter(Boolean)),
    areaBySlug: new Map(areas.map((a) => [a.slug, a.id])),
    seen: new Set<string>(),
  };

  for (const f of files) {
    if (!f.data) {
      await reportInvalidFile(st, f);
      continue;
    }
    const file = f.data;
    log(`  · ${file.batch}: ${file.listings.length} listing(s)`);
    const sources = await ensureSources(db, file, opts, summary);
    for (const l of file.listings) await loadListing(st, file, sources, l);
  }
  return summary;
}
