import { and, asc, eq, inArray } from "drizzle-orm";
import { libraryResourceChecks, libraryResources } from "@/db/schema";
import {
  RESOURCE_REVIEWED_ON,
  RESOURCE_SEED,
  RESOURCE_SEED_VERSION,
  validateResourceSeed,
  verificationFor,
  type SeedResource,
} from "@/lib/resources/seed";
import type { LinkStatus } from "@/lib/resources/link-status";
import { checkResourceUrl, type ResourceCheck } from "../resources/check";
import { interleaveByHost } from "./links";
import { recordError, valuesEqual, type RunContext } from "../store";

type Row = typeof libraryResources.$inferSelect;

/** The catalog fields the seed owns. Lifecycle (retirement) and link checks are never here. */
export function seedValues(r: SeedResource, sortOrder: number) {
  const v = verificationFor(r.evidence);
  return {
    slug: r.slug,
    title: r.title,
    organization: r.organization,
    organizationType: r.organizationType,
    description: r.description,
    categories: r.categories,
    audience: r.audience,
    resourceType: r.resourceType,
    sourceUrl: r.url,
    sortOrder,
    verificationStatus: v.verificationStatus,
    lastVerifiedOn: v.lastVerifiedOn,
    verificationNote: v.verificationNote,
  };
}

function sameValues(prev: Row, values: ReturnType<typeof seedValues>): boolean {
  return (Object.keys(values) as (keyof typeof values)[]).every((k) =>
    valuesEqual(prev[k], values[k]),
  );
}

/** The link state recorded in the review that produced the seed (used for new or moved URLs). */
function seedLinkState(r: SeedResource) {
  const v = verificationFor(r.evidence);
  return {
    linkStatus: v.linkStatus,
    linkCheckedAt: new Date(`${RESOURCE_REVIEWED_ON}T12:00:00Z`),
    linkCheckNote: r.evidence.kind === "blocked" ? "Recorded in the seed review" : null,
  };
}

/**
 * Load the Resource Library seed (src/lib/resources/seed.ts). Idempotent: unchanged rows are
 * left alone, so re-running changes nothing. A row that leaves the seed is kept and reported,
 * and a retired row stays retired: only an administrator changes a resource's lifecycle.
 */
export async function runResourcesLoadJob(ctx: RunContext): Promise<Record<string, unknown>> {
  const problems = validateResourceSeed();
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "resource_seed", message: p });
    return { published: false, problems };
  }
  ctx.counters.seen += RESOURCE_SEED.length;
  if (ctx.dryRun) return { dryRun: true, resources: RESOURCE_SEED.length };

  const existing = new Map((await ctx.db.select().from(libraryResources)).map((r) => [r.slug, r]));
  const now = new Date();
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  for (const [i, r] of RESOURCE_SEED.entries()) {
    const values = seedValues(r, (i + 1) * 10);
    const prev = existing.get(r.slug);
    if (!prev) {
      await ctx.db.insert(libraryResources).values({
        ...values,
        ...seedLinkState(r),
        seedVersion: RESOURCE_SEED_VERSION,
      });
      inserted++;
      continue;
    }
    if (sameValues(prev, values)) {
      unchanged++;
      continue;
    }
    // A new address invalidates the last link check; anything else keeps it.
    const link = prev.sourceUrl === values.sourceUrl ? {} : seedLinkState(r);
    await ctx.db
      .update(libraryResources)
      .set({ ...values, ...link, seedVersion: RESOURCE_SEED_VERSION, updatedAt: now })
      .where(eq(libraryResources.id, prev.id));
    updated++;
  }
  ctx.counters.inserted += inserted;
  ctx.counters.updated += updated;
  ctx.counters.unchanged += unchanged;
  const slugs = new Set(RESOURCE_SEED.map((r) => r.slug));
  const outsideSeed = [...existing.keys()].filter((s) => !slugs.has(s));
  return {
    published: true,
    seedVersion: RESOURCE_SEED_VERSION,
    resources: RESOURCE_SEED.length,
    inserted,
    updated,
    unchanged,
    outsideSeed,
  };
}

const ERROR_CODE: Partial<Record<LinkStatus, string>> = {
  moved: "resource_link_moved",
  broken: "resource_link_broken",
  blocked: "resource_link_blocked",
  unreachable: "resource_link_unreachable",
};

export type ResourceCheckOptions = { limit?: number; slug?: string; cache?: boolean };

/** Persist one check: append history, update the latest state, flag anything but "ok". */
export async function recordResourceCheck(
  ctx: RunContext,
  resource: Pick<Row, "id" | "slug" | "sourceUrl">,
  c: ResourceCheck,
): Promise<void> {
  if (c.status === "not_checked") return;
  await ctx.db.insert(libraryResourceChecks).values({
    resourceId: resource.id,
    runId: ctx.runId,
    checkedAt: c.checkedAt,
    url: c.url,
    linkStatus: c.status,
    httpStatus: c.httpStatus,
    finalUrl: c.finalUrl?.slice(0, 2000) ?? null,
    pageTitle: c.title,
    message: c.message?.slice(0, 500) ?? null,
  });
  await ctx.db
    .update(libraryResources)
    .set({
      linkStatus: c.status,
      linkCheckedAt: c.checkedAt,
      linkCheckNote: c.message?.slice(0, 500) ?? null,
    })
    .where(eq(libraryResources.id, resource.id));
  const code = ERROR_CODE[c.status];
  if (code)
    await recordError(ctx, {
      stage: "fetch",
      code,
      message: `Resource Library "${resource.slug}": ${c.message ?? c.status}`.slice(0, 500),
      sourceUrl: resource.sourceUrl,
      httpStatus: c.httpStatus,
    });
}

/**
 * Re-check every active resource link (`npm run data:resources -- check`). Results go to the
 * admin Resource Library page and the ingestion errors of this run. Nothing is rewritten,
 * retired or deleted automatically: a moved or broken link waits for an administrator.
 */
export async function runResourcesCheckJob(
  ctx: RunContext,
  opts: ResourceCheckOptions = {},
): Promise<Record<string, unknown>> {
  const where = opts.slug
    ? and(eq(libraryResources.status, "active"), eq(libraryResources.slug, opts.slug))
    : eq(libraryResources.status, "active");
  const rows = await ctx.db
    .select({
      id: libraryResources.id,
      slug: libraryResources.slug,
      url: libraryResources.sourceUrl,
    })
    .from(libraryResources)
    .where(where)
    .orderBy(asc(libraryResources.sortOrder));
  const picked = interleaveByHost(opts.limit ? rows.slice(0, opts.limit) : rows);
  ctx.log(`Checking ${picked.length} Resource Library links`);
  const tally: Record<string, number> = {};
  if (ctx.dryRun) return { dryRun: true, links: picked.length };
  const queue = [...picked];
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      ctx.counters.seen++;
      const c = await checkResourceUrl(r.url, { cache: opts.cache });
      tally[c.status] = (tally[c.status] ?? 0) + 1;
      await recordResourceCheck(ctx, { id: r.id, slug: r.slug, sourceUrl: r.url }, c);
      ctx.counters.updated++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { checked: picked.length, ...tally, needsReview: await resourcesNeedingReview(ctx) };
}

/** Slugs whose latest check needs an administrator (moved or broken). */
export async function resourcesNeedingReview(ctx: Pick<RunContext, "db">): Promise<string[]> {
  const rows = await ctx.db
    .select({ slug: libraryResources.slug })
    .from(libraryResources)
    .where(
      and(
        eq(libraryResources.status, "active"),
        inArray(libraryResources.linkStatus, ["moved", "broken"]),
      ),
    );
  return rows.map((r) => r.slug);
}
