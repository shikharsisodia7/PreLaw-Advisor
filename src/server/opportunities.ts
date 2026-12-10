import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import {
  authUser,
  issueReports,
  legalOpportunities,
  legalOpportunityPracticeAreas,
  opportunityCandidates,
  opportunityListingRevisions,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
  practiceAreas,
  savedOpportunities,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { FAILURE_FLAG_THRESHOLD } from "@/lib/opportunities/availability";
import type { OpportunityFilters } from "@/lib/opportunities/filters";
import { findDuplicates } from "@/lib/opportunities/normalize";

/*
 * Experience Finder loaders.
 *
 * Public loaders use the owner connection (`getDb()`, not subject to RLS), so EVERY public query
 * filters `publication_status = 'published'` explicitly. Saved opportunities are private and go
 * through `withUserScope`. Admin loaders are called only after the page's own role check.
 */

const lo = legalOpportunities;
const PUBLISHED = eq(lo.publicationStatus, "published");

/**
 * Still open on `today`: not recorded closed, and no fixed deadline before today. Date-only
 * comparison (`deadline >= today::date`), the same rule as `listingClosure` in availability.ts.
 */
const openOn = (today: string) =>
  sql`(${lo.availability} <> 'closed' and (${lo.deadlineKind} <> 'fixed' or ${lo.deadline} >= ${today}::date))`;

/** When a person last recorded the listing closed (only for listings that are closed now). */
const closedRecordedAt = sql<Date | null>`case when ${lo.availability} = 'closed' then (
    select max(ra.created_at) from ${opportunityReviewActions} ra
    where ra.opportunity_id = ${lo.id} and ra.action = 'marked_closed') end`.mapWith(
  lo.lastVerifiedAt,
);

/** Columns safe to show publicly. */
const publicColumns = {
  id: lo.id,
  slug: lo.slug,
  organization: lo.organization,
  title: lo.title,
  description: lo.description,
  category: lo.category,
  employerType: lo.employerType,
  city: lo.city,
  state: lo.state,
  country: lo.country,
  workMode: lo.workMode,
  compensation: lo.compensation,
  compensationText: lo.compensationText,
  terms: lo.terms,
  commitment: lo.commitment,
  eligibilityText: lo.eligibilityText,
  classYears: lo.classYears,
  undergradEligible: lo.undergradEligible,
  majorRequirements: lo.majorRequirements,
  experienceRequirements: lo.experienceRequirements,
  deadline: lo.deadline,
  deadlineKind: lo.deadlineKind,
  deadlineText: lo.deadlineText,
  applicationUrl: lo.applicationUrl,
  sourceUrl: lo.sourceUrl,
  sourceAuthority: lo.sourceAuthority,
  retrievedAt: lo.retrievedAt,
  lastVerifiedAt: lo.lastVerifiedAt,
  availability: lo.availability,
  verificationStatus: lo.verificationStatus,
  publishedAt: lo.publishedAt,
  closedRecordedAt,
  sourceName: opportunitySources.name,
  sourceOrganization: opportunitySources.organization,
  windowDays: opportunitySources.verificationFrequencyDays,
};

export type PublicOpportunity = Awaited<
  ReturnType<typeof listPublishedOpportunities>
>["rows"][number];

const escapeLike = (s: string) => s.replace(/[%_\\]/g, String.raw`\$&`);

function searchConditions(f: OpportunityFilters, c: SQL[]): void {
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    c.push(
      or(
        sql`to_tsvector('english', ${lo.title} || ' ' || ${lo.organization} || ' ' || ${lo.description}) @@ plainto_tsquery('english', ${f.q})`,
        sql`${lo.title} ilike ${like}`,
        sql`${lo.organization} ilike ${like}`,
      )!,
    );
  }
  if (f.state) c.push(eq(lo.state, f.state));
  if (f.city) {
    const cityLike = `%${escapeLike(f.city)}%`;
    c.push(sql`${lo.city} ilike ${cityLike}`);
  }
  if (f.mode) c.push(eq(lo.workMode, f.mode));
  if (f.pay === "paid") c.push(inArray(lo.compensation, ["paid", "stipend"]));
  if (f.pay === "unpaid") c.push(inArray(lo.compensation, ["unpaid", "academic_credit"]));
  if (f.category) c.push(eq(lo.category, f.category));
  if (f.area)
    c.push(sql`exists (
      select 1 from ${legalOpportunityPracticeAreas} lpa
      join ${practiceAreas} pa on pa.id = lpa.practice_area_id
      left join ${practiceAreas} parent on parent.id = pa.parent_id
      where lpa.opportunity_id = ${lo.id} and (pa.slug = ${f.area} or parent.slug = ${f.area}))`);
}

function eligibilityConditions(f: OpportunityFilters, c: SQL[]): void {
  if (f.employer) c.push(eq(lo.employerType, f.employer));
  if (f.undergrad) c.push(eq(lo.undergradEligible, "yes"));
  if (f.year) c.push(sql`${lo.classYears} @> array[${f.year}]::text[]`);
  if (f.majorReq === "has") c.push(isNotNull(lo.majorRequirements));
  if (f.majorReq === "none") c.push(isNull(lo.majorRequirements));
  if (f.expReq === "has") c.push(isNotNull(lo.experienceRequirements));
  if (f.expReq === "none") c.push(isNull(lo.experienceRequirements));
}

function timingConditions(f: OpportunityFilters, today: string, c: SQL[]): void {
  if (f.before)
    c.push(and(eq(lo.deadlineKind, "fixed"), lte(lo.deadline, f.before), gte(lo.deadline, today))!);
  if (f.accepting)
    // Same rule as displayAvailability: accepting, verified within the source's window, and
    // a fixed deadline (if any) not yet passed.
    c.push(sql`(${lo.availability} = 'accepting' and ${lo.verificationStatus} = 'verified'
      and ${lo.lastVerifiedAt} is not null
      and (${lo.lastVerifiedAt} at time zone ${DEFAULT_TIME_ZONE})::date
          >= ${today}::date - coalesce(${opportunitySources.verificationFrequencyDays}, 30)
      and (${lo.deadlineKind} <> 'fixed' or ${lo.deadline} >= ${today}::date))`);
  if (f.term) c.push(sql`${lo.terms} @> array[${f.term}]::text[]`);
  if (f.commitment) c.push(eq(lo.commitment, f.commitment));
}

function filterConditions(f: OpportunityFilters, today: string): SQL[] {
  const c: SQL[] = [PUBLISHED];
  // Closed and expired listings are hidden unless the reader asks for them.
  if (!f.includeClosed) c.push(openOn(today));
  searchConditions(f, c);
  eligibilityConditions(f, c);
  timingConditions(f, today, c);
  return c;
}

/** Open listings always first; then the reader's chosen order (nearest deadline by default). */
function orderFor(f: OpportunityFilters, today: string): SQL[] {
  const openFirst = sql`case when ${openOn(today)} then 0 else 1 end`;
  if (f.sort === "verified")
    return [
      openFirst,
      sql`${lo.lastVerifiedAt} desc nulls last`,
      asc(lo.organization),
      asc(lo.title),
    ];
  if (f.sort === "organization") return [openFirst, asc(lo.organization), asc(lo.title)];
  return [
    openFirst,
    sql`case when ${lo.deadlineKind} = 'fixed' and ${lo.deadline} >= ${today}::date then 0 else 1 end`,
    asc(lo.deadline),
    asc(lo.organization),
    asc(lo.title),
  ];
}

/**
 * Published listings only, filtered and paginated. Open listings come first (closed and expired
 * ones appear only with `includeClosed`), then upcoming fixed deadlines.
 */
export async function listPublishedOpportunities(
  f: OpportunityFilters,
  today: string,
  pageSize = 20,
) {
  const db = getDb();
  const where = and(...filterConditions(f, today));
  const countWhere = (w: SQL | undefined) =>
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(lo)
      .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
      .where(w);
  const [rows, total, withClosed] = await Promise.all([
    db
      .select(publicColumns)
      .from(lo)
      .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
      .where(where)
      .orderBy(...orderFor(f, today))
      .limit(pageSize)
      .offset((f.page - 1) * pageSize),
    countWhere(where),
    f.includeClosed
      ? null
      : countWhere(and(...filterConditions({ ...f, includeClosed: true }, today))),
  ]);
  const n = total[0]?.n ?? 0;
  return {
    rows,
    total: n,
    pageSize,
    /** Listings matching the other filters that are hidden because they are closed or expired. */
    hiddenClosed: withClosed ? Math.max(0, (withClosed[0]?.n ?? 0) - n) : 0,
  };
}

/** One published listing by slug (null when unknown or not published). */
export async function getPublishedOpportunity(slug: string) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const db = getDb();
  const [row] = await db
    .select(publicColumns)
    .from(lo)
    .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
    .where(and(PUBLISHED, eq(lo.slug, slug)))
    .limit(1);
  if (!row) return null;
  const areas = await db
    .select({ id: practiceAreas.id, slug: practiceAreas.slug, name: practiceAreas.name })
    .from(legalOpportunityPracticeAreas)
    .innerJoin(practiceAreas, eq(practiceAreas.id, legalOpportunityPracticeAreas.practiceAreaId))
    .where(eq(legalOpportunityPracticeAreas.opportunityId, row.id))
    .orderBy(asc(practiceAreas.name));
  return { ...row, areas };
}

/**
 * Published listing counts for browse and filters. `total` counts every published listing;
 * `openTotal` and `byCategory` count only listings still open on `today` (what the default
 * directory shows), so category links never promise listings the directory then hides.
 */
export async function publishedFacets(today: string) {
  const db = getDb();
  const [byCategory, byState, total, open] = await Promise.all([
    db
      .select({ category: lo.category, n: sql<number>`count(*)::int` })
      .from(lo)
      .where(and(PUBLISHED, openOn(today)))
      .groupBy(lo.category),
    db
      .select({ state: lo.state, n: sql<number>`count(*)::int` })
      .from(lo)
      .where(and(PUBLISHED, isNotNull(lo.state)))
      .groupBy(lo.state),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(lo)
      .where(PUBLISHED),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(lo)
      .where(and(PUBLISHED, openOn(today))),
  ]);
  return {
    total: total[0]?.n ?? 0,
    openTotal: open[0]?.n ?? 0,
    byCategory: Object.fromEntries(byCategory.map((r) => [r.category, r.n])) as Record<
      string,
      number
    >,
    states: byState.map((r) => r.state!).sort(),
  };
}

export async function listActivePracticeAreas() {
  return getDb()
    .select({ id: practiceAreas.id, slug: practiceAreas.slug, name: practiceAreas.name })
    .from(practiceAreas)
    .where(eq(practiceAreas.status, "active"))
    .orderBy(asc(practiceAreas.name));
}

// ── Saved (private, RLS) ────────────────────────────────────────────────────

export type SavedRow = {
  id: string;
  opportunityId: string;
  status: "interested" | "applying" | "applied" | "not_pursuing";
  notes: string | null;
  updatedAt: Date;
  /** Present while the listing is published. */
  listing: PublicOpportunity | null;
  /** When the listing is no longer public: what a student needs to know about it. */
  gone: { organization: string; title: string; publicationStatus: string } | null;
};

export async function listSavedOpportunities(userId: string): Promise<SavedRow[]> {
  const saved = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: savedOpportunities.id,
        opportunityId: savedOpportunities.opportunityId,
        status: savedOpportunities.status,
        notes: savedOpportunities.notes,
        updatedAt: savedOpportunities.updatedAt,
      })
      .from(savedOpportunities)
      .orderBy(desc(savedOpportunities.updatedAt)),
  );
  if (!saved.length) return [];
  const ids = saved.map((s) => s.opportunityId);
  const db = getDb();
  // Ids come only from this user's own RLS-scoped rows.
  const [published, all] = await Promise.all([
    db
      .select(publicColumns)
      .from(lo)
      .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
      .where(and(PUBLISHED, inArray(lo.id, ids))),
    db
      .select({
        id: lo.id,
        organization: lo.organization,
        title: lo.title,
        publicationStatus: lo.publicationStatus,
      })
      .from(lo)
      .where(inArray(lo.id, ids)),
  ]);
  const pub = new Map(published.map((p) => [p.id, p]));
  const meta = new Map(all.map((p) => [p.id, p]));
  return saved.map((s) => {
    const listing = pub.get(s.opportunityId) ?? null;
    const m = meta.get(s.opportunityId);
    return {
      ...s,
      listing,
      gone:
        listing || !m
          ? null
          : {
              organization: m.organization,
              title: m.title,
              publicationStatus: m.publicationStatus,
            },
    };
  });
}

/** Which of these published listings the user has saved (private, through RLS). */
export async function savedOpportunityIds(userId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({ id: savedOpportunities.opportunityId })
      .from(savedOpportunities)
      .where(inArray(savedOpportunities.opportunityId, ids)),
  );
  return new Set(rows.map((r) => r.id));
}

export async function savedEntryFor(userId: string, opportunityId: string) {
  const [row] = await withUserScope(userId, (tx) =>
    tx
      .select({ id: savedOpportunities.id, status: savedOpportunities.status })
      .from(savedOpportunities)
      .where(eq(savedOpportunities.opportunityId, opportunityId))
      .limit(1),
  );
  return row ?? null;
}

// ── Admin (call only after requireReviewerPage) ─────────────────────────────

const candidateListColumns = {
  id: opportunityCandidates.id,
  origin: opportunityCandidates.origin,
  status: opportunityCandidates.status,
  organization: opportunityCandidates.organization,
  title: opportunityCandidates.title,
  url: opportunityCandidates.url,
  fetchStatus: opportunityCandidates.fetchStatus,
  createdAt: opportunityCandidates.createdAt,
  duplicateOfOpportunityId: opportunityCandidates.duplicateOfOpportunityId,
  duplicateOfCandidateId: opportunityCandidates.duplicateOfCandidateId,
  sourceName: opportunitySources.name,
};

const listingListColumns = {
  id: lo.id,
  slug: lo.slug,
  organization: lo.organization,
  title: lo.title,
  publicationStatus: lo.publicationStatus,
  verificationStatus: lo.verificationStatus,
  availability: lo.availability,
  deadline: lo.deadline,
  deadlineKind: lo.deadlineKind,
  lastVerifiedAt: lo.lastVerifiedAt,
  nextCheckDue: lo.nextCheckDue,
  consecutiveCheckFailures: lo.consecutiveCheckFailures,
  lastAutoCheckAt: lo.lastAutoCheckAt,
  lastAutoCheckResult: lo.lastAutoCheckResult,
  updatedAt: lo.updatedAt,
};

export async function getReviewQueues(today: string) {
  const db = getDb();
  const open = inArray(opportunityCandidates.status, ["new", "in_review"]);
  const candidates = (where: SQL | undefined) =>
    db
      .select(candidateListColumns)
      .from(opportunityCandidates)
      .leftJoin(opportunitySources, eq(opportunitySources.id, opportunityCandidates.sourceId))
      .where(where)
      .orderBy(asc(opportunityCandidates.createdAt))
      .limit(100);
  const flaggedDup = or(
    isNotNull(opportunityCandidates.duplicateOfOpportunityId),
    isNotNull(opportunityCandidates.duplicateOfCandidateId),
  );
  const [fresh, needsInfo, duplicates, dueRecheck, failing, readyToPublish, all, pendingEdits] =
    await Promise.all([
      candidates(
        and(
          open,
          isNull(opportunityCandidates.duplicateOfOpportunityId),
          isNull(opportunityCandidates.duplicateOfCandidateId),
        ),
      ),
      candidates(eq(opportunityCandidates.status, "needs_info")),
      candidates(
        and(inArray(opportunityCandidates.status, ["new", "in_review", "needs_info"]), flaggedDup),
      ),
      db
        .select(listingListColumns)
        .from(lo)
        .where(and(PUBLISHED, or(isNull(lo.nextCheckDue), lte(lo.nextCheckDue, today))))
        .orderBy(asc(lo.nextCheckDue))
        .limit(100),
      db
        .select(listingListColumns)
        .from(lo)
        .where(
          and(
            gte(lo.consecutiveCheckFailures, FAILURE_FLAG_THRESHOLD),
            ne(lo.publicationStatus, "archived"),
          ),
        )
        .orderBy(desc(lo.consecutiveCheckFailures))
        .limit(100),
      db
        .select(listingListColumns)
        .from(lo)
        .where(
          and(
            eq(lo.verificationStatus, "verified"),
            inArray(lo.publicationStatus, ["draft", "in_review", "unpublished"]),
          ),
        )
        .orderBy(desc(lo.updatedAt))
        .limit(100),
      db.select(listingListColumns).from(lo).orderBy(desc(lo.updatedAt)).limit(200),
      db
        .select({
          ...listingListColumns,
          revisionId: opportunityListingRevisions.id,
          submittedAt: opportunityListingRevisions.submittedAt,
          submitter: authUser.email,
        })
        .from(opportunityListingRevisions)
        .innerJoin(lo, eq(lo.id, opportunityListingRevisions.opportunityId))
        .leftJoin(authUser, eq(authUser.id, opportunityListingRevisions.submittedBy))
        .where(eq(opportunityListingRevisions.status, "pending"))
        .orderBy(asc(opportunityListingRevisions.submittedAt))
        .limit(100),
    ]);
  return { fresh, needsInfo, duplicates, dueRecheck, failing, readyToPublish, all, pendingEdits };
}

/** Possible duplicates for a proposal among listings and other open candidates. */
export async function possibleDuplicates(
  proposal: { organization: string | null; title: string | null; url: string | null },
  excludeCandidateId?: string,
) {
  const db = getDb();
  const [listings, candidates] = await Promise.all([
    db
      .select({
        id: lo.id,
        slug: lo.slug,
        organization: lo.organization,
        title: lo.title,
        dedupeKey: lo.dedupeKey,
        applicationUrl: lo.applicationUrl,
        sourceUrl: lo.sourceUrl,
        publicationStatus: lo.publicationStatus,
      })
      .from(lo)
      .limit(5000),
    db
      .select({
        id: opportunityCandidates.id,
        organization: opportunityCandidates.organization,
        title: opportunityCandidates.title,
        dedupeKey: opportunityCandidates.dedupeKey,
        url: opportunityCandidates.url,
        status: opportunityCandidates.status,
      })
      .from(opportunityCandidates)
      .where(
        and(
          inArray(opportunityCandidates.status, ["new", "in_review", "needs_info", "approved"]),
          excludeCandidateId ? ne(opportunityCandidates.id, excludeCandidateId) : undefined,
        ),
      )
      .limit(5000),
  ]);
  return {
    listings: findDuplicates(
      proposal,
      listings.map((l) => ({ ...l, urls: [l.applicationUrl, l.sourceUrl] })),
    ),
    candidates: findDuplicates(
      proposal,
      candidates.map((c) => ({ ...c, urls: [c.url] })),
    ),
  };
}

export async function getCandidateDetail(id: string) {
  const db = getDb();
  const [row] = await db
    .select({
      c: opportunityCandidates,
      sourceName: opportunitySources.name,
      sourceOrganization: opportunitySources.organization,
      sourceUrl: opportunitySources.url,
      sourceAuthority: opportunitySources.authorityLevel,
      sourceAccess: opportunitySources.automatedAccess,
      submitter: authUser.email,
    })
    .from(opportunityCandidates)
    .leftJoin(opportunitySources, eq(opportunitySources.id, opportunityCandidates.sourceId))
    .leftJoin(authUser, eq(authUser.id, opportunityCandidates.submittedBy))
    .where(eq(opportunityCandidates.id, id))
    .limit(1);
  if (!row) return null;
  const [dups, history] = await Promise.all([
    possibleDuplicates(
      { organization: row.c.organization, title: row.c.title, url: row.c.url },
      row.c.id,
    ),
    reviewHistory({ candidateId: id }),
  ]);
  return { ...row, dups, history };
}

export async function reviewHistory(by: { candidateId?: string; opportunityId?: string }) {
  return getDb()
    .select({
      id: opportunityReviewActions.id,
      action: opportunityReviewActions.action,
      fromStatus: opportunityReviewActions.fromStatus,
      toStatus: opportunityReviewActions.toStatus,
      note: opportunityReviewActions.note,
      diff: opportunityReviewActions.diff,
      createdAt: opportunityReviewActions.createdAt,
      actor: authUser.email,
      candidateId: opportunityReviewActions.candidateId,
    })
    .from(opportunityReviewActions)
    .leftJoin(authUser, eq(authUser.id, opportunityReviewActions.actorId))
    .where(
      by.opportunityId
        ? eq(opportunityReviewActions.opportunityId, by.opportunityId)
        : eq(opportunityReviewActions.candidateId, by.candidateId!),
    )
    .orderBy(desc(opportunityReviewActions.createdAt))
    .limit(200);
}

export async function getListingDetail(id: string) {
  const db = getDb();
  const [row] = await db
    .select({
      o: lo,
      sourceName: opportunitySources.name,
      sourceOrganization: opportunitySources.organization,
      windowDays: opportunitySources.verificationFrequencyDays,
      sourceAccess: opportunitySources.automatedAccess,
    })
    .from(lo)
    .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
    .where(eq(lo.id, id))
    .limit(1);
  if (!row) return null;
  const [areaIds, verifications, history, reports, pending] = await Promise.all([
    db
      .select({ id: legalOpportunityPracticeAreas.practiceAreaId })
      .from(legalOpportunityPracticeAreas)
      .where(eq(legalOpportunityPracticeAreas.opportunityId, id)),
    db
      .select({ v: opportunityVerifications, actor: authUser.email })
      .from(opportunityVerifications)
      .leftJoin(authUser, eq(authUser.id, opportunityVerifications.actorId))
      .where(eq(opportunityVerifications.opportunityId, id))
      .orderBy(desc(opportunityVerifications.checkedAt))
      .limit(100),
    reviewHistory({ opportunityId: id }),
    db
      .select({
        number: issueReports.number,
        status: issueReports.status,
        category: issueReports.category,
        createdAt: issueReports.createdAt,
      })
      .from(issueReports)
      .where(eq(issueReports.opportunityId, id))
      .orderBy(desc(issueReports.createdAt))
      .limit(20),
    db
      .select({ r: opportunityListingRevisions, submitter: authUser.email })
      .from(opportunityListingRevisions)
      .leftJoin(authUser, eq(authUser.id, opportunityListingRevisions.submittedBy))
      .where(
        and(
          eq(opportunityListingRevisions.opportunityId, id),
          eq(opportunityListingRevisions.status, "pending"),
        ),
      )
      .limit(1),
  ]);
  return {
    ...row,
    areaIds: areaIds.map((a) => a.id),
    verifications,
    history,
    reports,
    /** A reviewer's edit awaiting an administrator (the live listing is unchanged). */
    pendingRevision: pending[0] ?? null,
  };
}

export async function listSources() {
  return getDb()
    .select()
    .from(opportunitySources)
    .orderBy(desc(opportunitySources.active), asc(opportunitySources.organization));
}

export async function getSource(id: string) {
  const [row] = await getDb()
    .select()
    .from(opportunitySources)
    .where(eq(opportunitySources.id, id))
    .limit(1);
  return row ?? null;
}
