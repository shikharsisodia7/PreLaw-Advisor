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
import type { SavedOpportunityStatus } from "@/db/schema/opportunities";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { FAILURE_FLAG_THRESHOLD } from "@/lib/opportunities/availability";
import {
  EXPERIENCE_TYPE_CATEGORIES,
  PAY_FILTER_COMPENSATION,
  type OpportunityFilters,
} from "@/lib/opportunities/filters";
import type { ListingStatus } from "@/lib/opportunities/availability";
import { findDuplicates } from "@/lib/opportunities/normalize";
import { publicCached } from "@/lib/public-cache";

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
 * The listing's status on `today`, the SQL twin of `listingStatus` in availability.ts (the
 * integration tests compare the two). Fixed deadlines compare date-only
 * (`deadline < today::date` means passed; the deadline day itself is still open).
 */
export const listingStatusSql = (today: string) => sql<ListingStatus>`(case
  when ${lo.availability} = 'closed'
       or (${lo.deadlineKind} = 'fixed' and ${lo.deadline} < ${today}::date)
    then case when ${lo.recurrence} = 'recurring' then 'upcoming' else 'closed' end
  when ${lo.availability} in ('accepting', 'upcoming')
       and ${lo.verificationStatus} = 'verified'
       and ${lo.lastVerifiedAt} is not null
       and (${lo.lastVerifiedAt} at time zone ${DEFAULT_TIME_ZONE})::date
           between ${today}::date - coalesce(${opportunitySources.verificationFrequencyDays}, 30)
               and ${today}::date
    then ${lo.availability}
  when ${lo.recurrence} = 'recurring' then 'upcoming'
  else 'unconfirmed'
end)`;

/** Shown in the default directory: every status except closed. */
const openOn = (today: string) => sql`${listingStatusSql(today)} <> 'closed'`;

/** When a person last recorded the listing closed (only for listings that are closed now). */
const closedRecordedAt = sql<Date | null>`case when ${lo.availability} = 'closed' then (
    select max(ra.created_at) from ${opportunityReviewActions} ra
    where ra.opportunity_id = ${lo.id} and ra.action in ('marked_closed', 'expired')) end`.mapWith(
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
  cycle: lo.cycle,
  recurrence: lo.recurrence,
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
  if (f.state)
    c.push(
      f.remote ? or(eq(lo.state, f.state), eq(lo.workMode, "remote"))! : eq(lo.state, f.state),
    );
  if (f.city) {
    const cityLike = `%${escapeLike(f.city)}%`;
    c.push(sql`${lo.city} ilike ${cityLike}`);
  }
  if (f.mode) c.push(eq(lo.workMode, f.mode));
  if (f.pay.length)
    c.push(
      inArray(lo.compensation, [...new Set(f.pay.flatMap((p) => PAY_FILTER_COMPENSATION[p]))]),
    );
  if (f.type) c.push(inArray(lo.category, EXPERIENCE_TYPE_CATEGORIES[f.type]));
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
  if (f.due === "rolling") c.push(eq(lo.deadlineKind, "rolling"));
  else if (f.due)
    c.push(
      sql`(${lo.deadlineKind} = 'fixed' and ${lo.deadline} between ${today}::date and ${today}::date + ${Number(f.due)}::int)`,
    );
  // Same rule as listingStatus: "accepting" needs a fresh human verification, an open cycle and
  // no passed deadline; a recurring program between cycles is "upcoming", never "accepting".
  if (f.status) c.push(sql`${listingStatusSql(today)} = ${f.status}`);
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

/**
 * Accepting first, then upcoming/recurring, then unconfirmed, then closed; within each, the
 * reader's chosen order (nearest deadline by default). The order is never a ranking.
 */
function orderFor(f: OpportunityFilters, today: string): SQL[] {
  const openFirst = sql`case ${listingStatusSql(today)} when 'accepting' then 0 when 'upcoming' then 1 when 'unconfirmed' then 2 else 3 end`;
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
async function listPublishedOpportunitiesUncached(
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
async function getPublishedOpportunityUncached(slug: string) {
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
 * `openTotal` and `byCategory` count only listings that are not closed on `today` (what the
 * default directory shows), so category links never promise listings the directory then hides.
 * `byStatus` counts every published listing by its status.
 */
async function publishedFacetsUncached(today: string) {
  const db = getDb();
  const status = listingStatusSql(today);
  const [byCategory, byState, byStatus] = await Promise.all([
    db
      .select({ category: lo.category, n: sql<number>`count(*)::int` })
      .from(lo)
      .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
      .where(and(PUBLISHED, openOn(today)))
      .groupBy(lo.category),
    db
      .select({ state: lo.state, n: sql<number>`count(*)::int` })
      .from(lo)
      .where(and(PUBLISHED, isNotNull(lo.state)))
      .groupBy(lo.state),
    db
      .select({ status, n: sql<number>`count(*)::int` })
      .from(lo)
      .leftJoin(opportunitySources, eq(opportunitySources.id, lo.sourceId))
      .where(PUBLISHED)
      // The status expression carries bound parameters, so group by its position.
      .groupBy(sql`1`),
  ]);
  const counts = Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Partial<
    Record<ListingStatus, number>
  >;
  const total = byStatus.reduce((n, r) => n + r.n, 0);
  return {
    total,
    openTotal: total - (counts.closed ?? 0),
    byStatus: {
      accepting: counts.accepting ?? 0,
      upcoming: counts.upcoming ?? 0,
      unconfirmed: counts.unconfirmed ?? 0,
      closed: counts.closed ?? 0,
    } satisfies Record<ListingStatus, number>,
    byCategory: Object.fromEntries(byCategory.map((r) => [r.category, r.n])) as Record<
      string,
      number
    >,
    states: byState.map((r) => r.state!).sort(),
  };
}

async function listActivePracticeAreasUncached() {
  return await getDb()
    .select({ id: practiceAreas.id, slug: practiceAreas.slug, name: practiceAreas.name })
    .from(practiceAreas)
    .where(eq(practiceAreas.status, "active"))
    .orderBy(asc(practiceAreas.name));
}

// ── Saved (private, RLS) ────────────────────────────────────────────────────

export type SavedRow = {
  id: string;
  opportunityId: string;
  status: SavedOpportunityStatus;
  notes: string | null;
  /** The student's own target date (date-only), if set. */
  ownDeadline: string | null;
  /** When the student applied (date-only), if recorded. */
  appliedOn: string | null;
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
        ownDeadline: savedOpportunities.ownDeadline,
        appliedOn: savedOpportunities.appliedOn,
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
  return await getDb()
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
  return await getDb()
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

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listPublishedOpportunities = publicCached(
  "opportunities.listPublishedOpportunities",
  listPublishedOpportunitiesUncached,
);
export const getPublishedOpportunity = publicCached(
  "opportunities.getPublishedOpportunity",
  getPublishedOpportunityUncached,
);
export const publishedFacets = publicCached(
  "opportunities.publishedFacets",
  publishedFacetsUncached,
);
export const listActivePracticeAreas = publicCached(
  "opportunities.listActivePracticeAreas",
  listActivePracticeAreasUncached,
);
