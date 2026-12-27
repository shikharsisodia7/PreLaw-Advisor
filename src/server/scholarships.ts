import "server-only";
import { and, asc, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  externalScholarshipChecks,
  externalScholarshipPracticeAreas,
  externalScholarshipRevisions,
  externalScholarships,
  practiceAreas,
  savedScholarships,
  type SavedScholarshipStatus,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE, addDays } from "@/lib/deadlines";
import { RECORDED_CLAIM_DAYS, type ScholarshipStatus } from "@/lib/scholarships/status";
import { stagesFor, type ScholarshipFilters } from "@/lib/scholarships/filters";
import { publicCached } from "@/lib/public-cache";

/*
 * Scholarship Finder loaders.
 *
 * Public loaders use the owner connection (`getDb()`, not subject to RLS), so EVERY public query
 * filters `verification_status = 'verified'` explicitly; the RLS policy
 * `external_scholarships_public` is a second line of defense. Saved scholarships are private and
 * go through `withUserScope`. Admin loaders are called only after the page's own role check.
 */

const s = externalScholarships;
const VERIFIED = eq(s.verificationStatus, "verified");

/**
 * The derived status in SQL: the same rules as `scholarshipStatus` (src/lib/scholarships/
 * status.ts), on date-only values. Kept in step by tests/integration/scholarships.test.ts.
 */
export function scholarshipStatusSql(today: string): SQL<ScholarshipStatus> {
  return sql<ScholarshipStatus>`(case
    when ${s.availability} = 'discontinued' then 'discontinued'
    when ${s.deadlineKind} = 'fixed' and ${s.deadline} < ${today}::date then 'closed'
    when ${s.availability} = 'closed' then 'closed'
    when ${s.opensOn} > ${today}::date then 'upcoming'
    when ${s.deadlineKind} = 'fixed' and (${s.opensOn} <= ${today}::date or ${s.availability} = 'accepting') then 'accepting'
    when ${s.deadlineKind} = 'fixed' and ${s.availability} = 'upcoming' then 'upcoming'
    when ${s.deadlineKind} = 'fixed' then 'unknown'
    when ${s.availability} in ('accepting', 'upcoming')
      and ${s.lastVerifiedAt} is not null
      and (${s.lastVerifiedAt} at time zone ${DEFAULT_TIME_ZONE})::date >= ${addDays(today, -RECORDED_CLAIM_DAYS)}::date
      then ${s.availability}
    else 'unknown' end)`;
}

/** Columns safe to show publicly (no operational check fields). */
export const publicScholarshipColumns = {
  id: s.id,
  slug: s.slug,
  name: s.name,
  provider: s.provider,
  sponsorType: s.sponsorType,
  sourceUrl: s.sourceUrl,
  applicationUrl: s.applicationUrl,
  amountText: s.amountText,
  amountMinUsd: s.amountMinUsd,
  amountMaxUsd: s.amountMaxUsd,
  eligibility: s.eligibility,
  academicRequirements: s.academicRequirements,
  geographyScope: s.geographyScope,
  geographyStates: s.geographyStates,
  geographyNote: s.geographyNote,
  audienceStages: s.audienceStages,
  renewable: s.renewable,
  opensOn: s.opensOn,
  opensText: s.opensText,
  deadline: s.deadline,
  deadlineKind: s.deadlineKind,
  deadlineText: s.deadlineText,
  deadlineCycle: s.deadlineCycle,
  recurrence: s.recurrence,
  availability: s.availability,
  evidence: s.evidence,
  retrievedAt: s.retrievedAt,
  lastVerifiedAt: s.lastVerifiedAt,
  reviewedBy: s.reviewedBy,
};

export type PublicScholarship = Pick<
  typeof externalScholarships.$inferSelect,
  keyof typeof publicScholarshipColumns
>;

const escapeLike = (v: string) => v.replace(/[%_\\]/g, String.raw`\$&`);

function textConditions(f: ScholarshipFilters, c: SQL[]): void {
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    c.push(
      or(
        sql`to_tsvector('english', ${s.name} || ' ' || ${s.provider} || ' ' || coalesce(${s.eligibility}, '')) @@ plainto_tsquery('english', ${f.q})`,
        sql`${s.name} ilike ${like}`,
        sql`${s.provider} ilike ${like}`,
      )!,
    );
  }
  if (f.stage)
    c.push(
      sql`${s.audienceStages} && array[${sql.join(
        stagesFor(f.stage).map((v) => sql`${v}`),
        sql`, `,
      )}]::text[]`,
    );
  if (f.sponsor) c.push(eq(s.sponsorType, f.sponsor));
  if (f.area)
    c.push(sql`exists (
      select 1 from ${externalScholarshipPracticeAreas} spa
      join ${practiceAreas} pa on pa.id = spa.practice_area_id
      left join ${practiceAreas} parent on parent.id = pa.parent_id
      where spa.scholarship_id = ${s.id} and (pa.slug = ${f.area} or parent.slug = ${f.area}))`);
}

function placeConditions(f: ScholarshipFilters, c: SQL[]): void {
  if (f.state) {
    const inState = sql`${s.geographyStates} @> array[${f.state}]::text[]`;
    c.push(
      f.stateOnly
        ? inState
        : sql`((${s.geographyScope} = 'national' and cardinality(${s.geographyStates}) = 0) or ${inState})`,
    );
  }
  if (f.scope === "national") c.push(eq(s.geographyScope, "national"));
  if (f.scope === "restricted") c.push(sql`${s.geographyScope} <> 'national'`);
}

function moneyConditions(f: ScholarshipFilters, c: SQL[]): void {
  // A scholarship matches when its stated range overlaps the requested one. Unstated amounts
  // never match an amount filter (the page says so).
  if (f.minAmount !== null)
    c.push(sql`coalesce(${s.amountMaxUsd}, ${s.amountMinUsd}) >= ${f.minAmount}`);
  if (f.maxAmount !== null)
    c.push(sql`coalesce(${s.amountMinUsd}, ${s.amountMaxUsd}) <= ${f.maxAmount}`);
  if (f.renewable === "yes") c.push(eq(s.renewable, true));
  if (f.renewable === "no") c.push(eq(s.renewable, false));
}

function timingConditions(f: ScholarshipFilters, today: string, c: SQL[]): void {
  const status = scholarshipStatusSql(today);
  if (f.status === "open") c.push(sql`${status} in ('accepting', 'upcoming', 'unknown')`);
  else if (f.status) c.push(sql`${status} = ${f.status}`);
  else c.push(sql`${status} <> 'discontinued'`);
  const fixedFrom = sql`${s.deadlineKind} = 'fixed' and ${s.deadline} >= ${today}::date`;
  if (f.within) c.push(sql`(${fixedFrom} and ${s.deadline} <= ${addDays(today, f.within)}::date)`);
  if (f.before) c.push(sql`(${fixedFrom} and ${s.deadline} <= ${f.before}::date)`);
}

export function scholarshipConditions(f: ScholarshipFilters, today: string): SQL[] {
  const c: SQL[] = [VERIFIED];
  textConditions(f, c);
  placeConditions(f, c);
  moneyConditions(f, c);
  timingConditions(f, today, c);
  return c;
}

/** The reader's chosen order. Never a ranking: deadline, name or stated amount only. */
export function scholarshipOrder(f: ScholarshipFilters, today: string): SQL[] {
  if (f.sort === "name") return [asc(s.name), asc(s.provider)];
  if (f.sort === "amount")
    return [sql`coalesce(${s.amountMaxUsd}, ${s.amountMinUsd}) desc nulls last`, asc(s.name)];
  // Upcoming fixed deadlines first (soonest first), then scholarships without a dated deadline,
  // then deadlines that have passed (most recent first).
  return [
    sql`case when ${s.deadlineKind} = 'fixed' and ${s.deadline} >= ${today}::date then 0
             when ${s.deadlineKind} = 'fixed' then 2 else 1 end`,
    sql`case when ${s.deadline} >= ${today}::date then ${s.deadline} end asc nulls last`,
    sql`${s.deadline} desc nulls last`,
    asc(s.name),
  ];
}

export type ScholarshipListRow = PublicScholarship & { status: ScholarshipStatus };

async function listPublicScholarshipsUncached(
  f: ScholarshipFilters,
  today: string,
  pageSize = 25,
): Promise<{ rows: ScholarshipListRow[]; total: number; pageSize: number }> {
  const db = getDb();
  const where = and(...scholarshipConditions(f, today));
  const [rows, total] = await Promise.all([
    db
      .select({ ...publicScholarshipColumns, status: scholarshipStatusSql(today) })
      .from(s)
      .where(where)
      .orderBy(...scholarshipOrder(f, today))
      .limit(pageSize)
      .offset((f.page - 1) * pageSize),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(s)
      .where(where),
  ]);
  return { rows: rows as ScholarshipListRow[], total: total[0]?.n ?? 0, pageSize };
}

/** Totals for the directory header and empty states. */
async function scholarshipFacetsUncached(today: string) {
  const rows = await getDb()
    .select({ status: scholarshipStatusSql(today), n: sql<number>`count(*)::int` })
    .from(s)
    .where(VERIFIED)
    .groupBy(sql`1`);
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<
    Record<ScholarshipStatus, number>
  >;
  const total = rows.reduce((a, r) => a + r.n, 0);
  return { total, byStatus: by };
}

/** Areas of law that at least one verified scholarship is linked to. */
async function scholarshipAreasUncached() {
  return await getDb()
    .selectDistinct({ id: practiceAreas.id, slug: practiceAreas.slug, name: practiceAreas.name })
    .from(externalScholarshipPracticeAreas)
    .innerJoin(practiceAreas, eq(practiceAreas.id, externalScholarshipPracticeAreas.practiceAreaId))
    .innerJoin(s, eq(s.id, externalScholarshipPracticeAreas.scholarshipId))
    .where(VERIFIED)
    .orderBy(asc(practiceAreas.name));
}

/** States that at least one verified scholarship is limited to. */
async function scholarshipStatesUncached(): Promise<string[]> {
  const rows = await getDb()
    .select({ st: sql<string>`unnest(${s.geographyStates})` })
    .from(s)
    .where(VERIFIED);
  return [...new Set(rows.map((r) => r.st))].sort((a, b) => a.localeCompare(b));
}

/** One verified scholarship by slug (null when unknown or not verified). */
async function getPublicScholarshipUncached(slug: string, today: string) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const db = getDb();
  const [row] = await db
    .select({ ...publicScholarshipColumns, status: scholarshipStatusSql(today) })
    .from(s)
    .where(and(VERIFIED, eq(s.slug, slug)))
    .limit(1);
  if (!row) return null;
  const areas = await db
    .select({ id: practiceAreas.id, slug: practiceAreas.slug, name: practiceAreas.name })
    .from(externalScholarshipPracticeAreas)
    .innerJoin(practiceAreas, eq(practiceAreas.id, externalScholarshipPracticeAreas.practiceAreaId))
    .where(eq(externalScholarshipPracticeAreas.scholarshipId, row.id))
    .orderBy(asc(practiceAreas.name));
  return { ...(row as ScholarshipListRow), areas };
}

// ── Saved (private, RLS) ────────────────────────────────────────────────────

export type SavedScholarshipRow = {
  id: string;
  scholarshipId: string;
  status: SavedScholarshipStatus;
  notes: string | null;
  myDeadline: string | null;
  awardAmountUsd: number | null;
  awardNote: string | null;
  updatedAt: Date;
  /** Present while the scholarship is public (verified). */
  scholarship: ScholarshipListRow | null;
  /** When it is no longer public: its name, so the student knows what the item was. */
  gone: { name: string; provider: string } | null;
};

/**
 * The user's saved scholarships. Runs under RLS: the user sees only their own rows, and the join
 * returns only scholarships that are public.
 */
export async function listSavedScholarships(
  userId: string,
  today: string,
): Promise<SavedScholarshipRow[]> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        saved: savedScholarships,
        scholarship: { ...publicScholarshipColumns, status: scholarshipStatusSql(today) },
      })
      .from(savedScholarships)
      .leftJoin(s, eq(s.id, savedScholarships.scholarshipId))
      .orderBy(desc(savedScholarships.updatedAt)),
  );
  const missing = rows.filter((r) => !r.scholarship?.id).map((r) => r.saved.scholarshipId);
  // Ids come only from this user's own RLS-scoped rows; only the name and provider are read.
  const gone = missing.length
    ? new Map(
        (
          await getDb()
            .select({ id: s.id, name: s.name, provider: s.provider })
            .from(s)
            .where(inArray(s.id, missing))
        ).map((g) => [g.id, g]),
      )
    : new Map<string, { name: string; provider: string }>();
  return rows.map(({ saved, scholarship }) => ({
    id: saved.id,
    scholarshipId: saved.scholarshipId,
    status: saved.status,
    notes: saved.notes,
    myDeadline: saved.myDeadline,
    awardAmountUsd: saved.awardAmountUsd,
    awardNote: saved.awardNote,
    updatedAt: saved.updatedAt,
    scholarship: scholarship?.id ? (scholarship as ScholarshipListRow) : null,
    gone: scholarship?.id ? null : (gone.get(saved.scholarshipId) ?? null),
  }));
}

/** Which of these scholarships the user saved (private, through RLS). */
export async function savedScholarshipIds(userId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({ id: savedScholarships.scholarshipId })
      .from(savedScholarships)
      .where(inArray(savedScholarships.scholarshipId, ids)),
  );
  return new Set(rows.map((r) => r.id));
}

export async function savedScholarshipFor(userId: string, scholarshipId: string) {
  const [row] = await withUserScope(userId, (tx) =>
    tx
      .select({ id: savedScholarships.id, status: savedScholarships.status })
      .from(savedScholarships)
      .where(eq(savedScholarships.scholarshipId, scholarshipId))
      .limit(1),
  );
  return row ?? null;
}

export type SavedScholarshipDeadline = {
  savedId: string;
  slug: string;
  name: string;
  provider: string;
  /** The date that applies: the student's own date when set, otherwise the provider's. */
  date: string;
  /** "mine" when the student set their own date; "provider" for the published deadline. */
  basis: "mine" | "provider";
  providerDeadline: string | null;
  deadlineText: string | null;
  status: SavedScholarshipStatus;
  sourceUrl: string;
};

/**
 * Dated deadlines of saved scholarships the student is still working on (interested or
 * preparing), for the deadlines calendar, its .ics export and notifications. Both dates are
 * date-only strings.
 */
export async function savedScholarshipDeadlines(
  userId: string,
): Promise<SavedScholarshipDeadline[]> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        savedId: savedScholarships.id,
        myDeadline: savedScholarships.myDeadline,
        status: savedScholarships.status,
        slug: s.slug,
        name: s.name,
        provider: s.provider,
        deadline: s.deadline,
        deadlineKind: s.deadlineKind,
        deadlineText: s.deadlineText,
        sourceUrl: s.sourceUrl,
      })
      .from(savedScholarships)
      .innerJoin(s, eq(s.id, savedScholarships.scholarshipId))
      .where(inArray(savedScholarships.status, ["interested", "preparing"])),
  );
  const out: SavedScholarshipDeadline[] = [];
  for (const r of rows) {
    const providerDeadline = r.deadlineKind === "fixed" ? r.deadline : null;
    const date = r.myDeadline ?? providerDeadline;
    if (!date) continue;
    out.push({
      savedId: r.savedId,
      slug: r.slug,
      name: r.name,
      provider: r.provider,
      date,
      basis: r.myDeadline ? "mine" : "provider",
      providerDeadline,
      deadlineText: r.deadlineText,
      status: r.status,
      sourceUrl: r.sourceUrl,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Outside scholarships the student recorded as awarded (for financial planning). */
export async function awardedScholarships(userId: string) {
  return withUserScope(userId, (tx) =>
    tx
      .select({
        id: savedScholarships.id,
        amount: savedScholarships.awardAmountUsd,
        note: savedScholarships.awardNote,
        name: s.name,
        provider: s.provider,
        slug: s.slug,
        renewable: s.renewable,
      })
      .from(savedScholarships)
      // Left join: an award stays on the student's record even if the listing is withdrawn.
      .leftJoin(s, eq(s.id, savedScholarships.scholarshipId))
      .where(eq(savedScholarships.status, "awarded"))
      .orderBy(asc(s.name)),
  );
}

// ── Admin (call only after the page's own role check) ───────────────────────

export type AdminScholarshipView = "attention" | "all" | "unverified";

export async function listScholarshipsForAdmin(view: AdminScholarshipView, today: string) {
  let where: SQL | undefined;
  if (view === "attention")
    where = sql`(${s.needsReview} or ${s.consecutiveCheckFailures} > 0 or ${s.lastAutoCheckResult} in ('changed', 'not_found', 'blocked', 'fetch_failed'))`;
  else if (view === "unverified") where = sql`${s.verificationStatus} <> 'verified'`;
  return await getDb()
    .select({
      id: s.id,
      slug: s.slug,
      name: s.name,
      provider: s.provider,
      verificationStatus: s.verificationStatus,
      status: scholarshipStatusSql(today),
      deadline: s.deadline,
      deadlineKind: s.deadlineKind,
      lastVerifiedAt: s.lastVerifiedAt,
      fetchMethod: s.fetchMethod,
      lastAutoCheckAt: s.lastAutoCheckAt,
      lastAutoCheckResult: s.lastAutoCheckResult,
      consecutiveCheckFailures: s.consecutiveCheckFailures,
      needsReview: s.needsReview,
      needsReviewReason: s.needsReviewReason,
      sourceUrl: s.sourceUrl,
    })
    .from(s)
    .where(where)
    .orderBy(desc(s.needsReview), desc(s.consecutiveCheckFailures), asc(s.name));
}

export async function adminScholarshipCounts() {
  const [row] = await getDb()
    .select({
      total: sql<number>`count(*)::int`,
      verified: sql<number>`count(*) filter (where ${s.verificationStatus} = 'verified')::int`,
      needsReview: sql<number>`count(*) filter (where ${s.needsReview})::int`,
      failing: sql<number>`count(*) filter (where ${s.consecutiveCheckFailures} > 0)::int`,
      changed: sql<number>`count(*) filter (where ${s.lastAutoCheckResult} = 'changed')::int`,
      neverChecked: sql<number>`count(*) filter (where ${s.lastAutoCheckAt} is null)::int`,
    })
    .from(s);
  return row!;
}

export async function getScholarshipAdminDetail(id: string, today: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = getDb();
  const [row] = await db
    .select({ s, status: scholarshipStatusSql(today) })
    .from(s)
    .where(eq(s.id, id))
    .limit(1);
  if (!row) return null;
  const [areas, checks, revisions] = await Promise.all([
    db
      .select({ slug: practiceAreas.slug, name: practiceAreas.name })
      .from(externalScholarshipPracticeAreas)
      .innerJoin(
        practiceAreas,
        eq(practiceAreas.id, externalScholarshipPracticeAreas.practiceAreaId),
      )
      .where(eq(externalScholarshipPracticeAreas.scholarshipId, id)),
    db
      .select()
      .from(externalScholarshipChecks)
      .where(eq(externalScholarshipChecks.scholarshipId, id))
      .orderBy(desc(externalScholarshipChecks.checkedAt))
      .limit(50),
    db
      .select()
      .from(externalScholarshipRevisions)
      .where(eq(externalScholarshipRevisions.scholarshipId, id))
      .orderBy(desc(externalScholarshipRevisions.createdAt))
      .limit(50),
  ]);
  return { ...row.s, status: row.status, areas, checks, revisions };
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listPublicScholarships = publicCached(
  "scholarships.listPublicScholarships",
  listPublicScholarshipsUncached,
);
export const scholarshipFacets = publicCached(
  "scholarships.scholarshipFacets",
  scholarshipFacetsUncached,
);
export const scholarshipAreas = publicCached(
  "scholarships.scholarshipAreas",
  scholarshipAreasUncached,
);
export const scholarshipStates = publicCached(
  "scholarships.scholarshipStates",
  scholarshipStatesUncached,
);
export const getPublicScholarship = publicCached(
  "scholarships.getPublicScholarship",
  getPublicScholarshipUncached,
);
