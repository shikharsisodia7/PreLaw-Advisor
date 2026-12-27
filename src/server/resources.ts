import "server-only";
import { and, asc, desc, eq, inArray, or, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { libraryResourceChecks, libraryResources, savedResources } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import {
  FOLD_FROM,
  FOLD_TO,
  categoriesMatching,
  pickRoundRobin,
  escapeLike,
  searchTerms,
  type ResourceFilters,
} from "@/lib/resources/filters";
import {
  RESOURCE_CATEGORIES,
  type OrganizationType,
  type ResourceAudience,
  type ResourceCategory,
} from "@/lib/resources/labels";
import type { LinkStatus } from "@/lib/resources/link-status";
import { publicCached } from "@/lib/public-cache";

/*
 * Resource Library queries. The catalog is public reference data read with the owner
 * connection; bookmarks are private and always read through withUserScope (RLS).
 */

const lr = libraryResources;

export const publicColumns = {
  id: lr.id,
  slug: lr.slug,
  title: lr.title,
  organization: lr.organization,
  organizationType: lr.organizationType,
  description: lr.description,
  categories: lr.categories,
  audience: lr.audience,
  resourceType: lr.resourceType,
  sourceUrl: lr.sourceUrl,
  verificationStatus: lr.verificationStatus,
  lastVerifiedOn: lr.lastVerifiedOn,
  linkStatus: lr.linkStatus,
  linkCheckedAt: lr.linkCheckedAt,
};
export type PublicResource = Pick<typeof libraryResources.$inferSelect, keyof typeof publicColumns>;

const ACTIVE = eq(lr.status, "active");

const folded = (col: SQLWrapper) => sql`translate(lower(${col}), ${FOLD_FROM}, ${FOLD_TO})`;

/** One search term: any text field contains it, or the resource is in a category it names. */
function termCondition(term: string): SQL {
  const like = `%${escapeLike(term)}%`;
  const parts: SQL[] = [
    sql`${folded(lr.title)} like ${like}`,
    sql`${folded(lr.organization)} like ${like}`,
    sql`${folded(lr.description)} like ${like}`,
  ];
  const cats = categoriesMatching(term);
  if (cats.length) parts.push(sql`${lr.categories} && ${sql.param(cats)}::text[]`);
  return or(...parts)!;
}

export function filterConditions(f: ResourceFilters): SQL[] {
  const where: SQL[] = [ACTIVE];
  if (f.category) where.push(sql`${lr.categories} @> ${sql.param([f.category])}::text[]`);
  if (f.audience) where.push(inArray(lr.audience, [f.audience, "both"] as ResourceAudience[]));
  if (f.org) where.push(eq(lr.organizationType, f.org));
  if (f.type) where.push(eq(lr.resourceType, f.type));
  for (const t of searchTerms(f.q)) where.push(termCondition(t));
  return where;
}

/**
 * Active resources matching the filters. Order is editorial (seed order), with a title match
 * first when searching and the category's own resources first on a category page. It is never
 * a ranking of organizations.
 */
async function listResourcesUncached(f: ResourceFilters): Promise<PublicResource[]> {
  const order: SQL[] = [];
  const terms = searchTerms(f.q);
  if (terms.length) {
    const like = `%${escapeLike(terms.join(" "))}%`;
    order.push(sql`case when ${folded(lr.title)} like ${like} then 0 else 1 end`);
  }
  if (f.category) order.push(sql`case when ${lr.categories}[1] = ${f.category} then 0 else 1 end`);
  return await getDb()
    .select(publicColumns)
    .from(lr)
    .where(and(...filterConditions(f)))
    .orderBy(...order, asc(lr.sortOrder), asc(lr.title));
}

/** Active resources per category (a resource counts in every category it belongs to). */
async function categoryCountsUncached(): Promise<Record<ResourceCategory, number>> {
  const rows = await getDb().execute<{ category: string; n: number }>(sql`
    select c as category, count(*)::int as n
    from library_resources, unnest(categories) as c
    where status = 'active'
    group by c`);
  const out = Object.fromEntries(RESOURCE_CATEGORIES.map((c) => [c, 0])) as Record<
    ResourceCategory,
    number
  >;
  for (const r of rows.rows) if (r.category in out) out[r.category as ResourceCategory] = r.n;
  return out;
}

async function activeResourceTotalUncached(): Promise<number> {
  const [r] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(lr)
    .where(ACTIVE);
  return r?.n ?? 0;
}

/**
 * A few resources for a page's context, taken in turn from each listed category (by primary
 * category, in the order given) so one topic does not crowd out the rest; verified resources
 * before not-machine-verified ones, editorial order after that.
 */
async function relatedResourcesUncached(
  categories: readonly ResourceCategory[],
  opts: {
    limit?: number;
    audience?: Exclude<ResourceAudience, "both">;
    /** Only these kinds of publisher (for example professional associations). */
    organizationTypes?: readonly OrganizationType[];
  } = {},
): Promise<PublicResource[]> {
  if (!categories.length) return [];
  const cats = [...new Set(categories)];
  const limit = Math.max(1, Math.min(opts.limit ?? 4, 12));
  const where: SQL[] = [ACTIVE, sql`${lr.categories} && ${sql.param(cats)}::text[]`];
  if (opts.audience)
    where.push(inArray(lr.audience, [opts.audience, "both"] as ResourceAudience[]));
  if (opts.organizationTypes?.length)
    where.push(inArray(lr.organizationType, [...opts.organizationTypes]));
  // A link known to be broken is not recommended in context (it stays in the library, flagged).
  where.push(sql`${lr.linkStatus} <> 'broken'`);
  const rows = await getDb()
    .select(publicColumns)
    .from(lr)
    .where(and(...where))
    .orderBy(
      sql`case when ${lr.verificationStatus} = 'verified' then 0 else 1 end`,
      asc(lr.sortOrder),
    );
  return pickRoundRobin(rows, cats, limit);
}

// ── Bookmarks (private, RLS) ────────────────────────────────────────────────

export async function savedResourceIds(userId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({ id: savedResources.resourceId })
      .from(savedResources)
      .where(inArray(savedResources.resourceId, ids)),
  );
  return new Set(rows.map((r) => r.id));
}

export type SavedResourceRow = {
  id: string;
  note: string | null;
  savedAt: Date;
  resource: PublicResource & { status: "active" | "retired"; retiredAt: Date | null };
};

export async function listSavedResources(userId: string): Promise<SavedResourceRow[]> {
  // The join runs under RLS too: library_resources is readable by the app role.
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: savedResources.id,
        note: savedResources.note,
        savedAt: savedResources.createdAt,
        resource: { ...publicColumns, status: lr.status, retiredAt: lr.retiredAt },
      })
      .from(savedResources)
      .innerJoin(lr, eq(lr.id, savedResources.resourceId))
      .orderBy(desc(savedResources.createdAt)),
  );
  return rows;
}

export async function savedResourceCount(userId: string): Promise<number> {
  const [r] = await withUserScope(userId, (tx) =>
    tx.select({ n: sql<number>`count(*)::int` }).from(savedResources),
  );
  return r?.n ?? 0;
}

// ── Admin (call only after requireAdminPage) ────────────────────────────────

export type AdminResourceFilter = {
  status: "active" | "retired" | "all";
  link: LinkStatus | "review" | null;
  q: string | null;
};

export async function listResourcesAdmin(f: AdminResourceFilter) {
  const where: SQL[] = [];
  if (f.status !== "all") where.push(eq(lr.status, f.status));
  if (f.link === "review") where.push(inArray(lr.linkStatus, ["moved", "broken"]));
  else if (f.link) where.push(eq(lr.linkStatus, f.link));
  for (const t of searchTerms(f.q)) where.push(termCondition(t));
  return await getDb()
    .select({
      ...publicColumns,
      status: lr.status,
      retiredAt: lr.retiredAt,
      retiredReason: lr.retiredReason,
      verificationNote: lr.verificationNote,
      linkCheckNote: lr.linkCheckNote,
      seedVersion: lr.seedVersion,
    })
    .from(lr)
    .where(where.length ? and(...where) : undefined)
    .orderBy(
      sql`case ${lr.linkStatus} when 'broken' then 0 when 'moved' then 1 when 'unreachable' then 2 else 3 end`,
      asc(lr.sortOrder),
    );
}

export async function resourceLinkSummary(): Promise<Record<string, number>> {
  const rows = await getDb()
    .select({
      s: lr.linkStatus,
      v: lr.verificationStatus,
      st: lr.status,
      n: sql<number>`count(*)::int`,
    })
    .from(lr)
    .groupBy(lr.linkStatus, lr.verificationStatus, lr.status);
  const out: Record<string, number> = {};
  for (const r of rows) {
    out[`status:${r.st}`] = (out[`status:${r.st}`] ?? 0) + r.n;
    if (r.st !== "active") continue;
    out[`link:${r.s}`] = (out[`link:${r.s}`] ?? 0) + r.n;
    out[`verification:${r.v}`] = (out[`verification:${r.v}`] ?? 0) + r.n;
  }
  return out;
}

export async function recentResourceChecks(resourceId: string, limit = 5) {
  return await getDb()
    .select()
    .from(libraryResourceChecks)
    .where(eq(libraryResourceChecks.resourceId, resourceId))
    .orderBy(desc(libraryResourceChecks.checkedAt))
    .limit(limit);
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listResources = publicCached("resources.listResources", listResourcesUncached);
export const categoryCounts = publicCached("resources.categoryCounts", categoryCountsUncached);
export const activeResourceTotal = publicCached(
  "resources.activeResourceTotal",
  activeResourceTotalUncached,
);
export const relatedResources = publicCached(
  "resources.relatedResources",
  relatedResourcesUncached,
);
