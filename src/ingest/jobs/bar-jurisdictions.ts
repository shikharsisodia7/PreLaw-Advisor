import { barJurisdictions } from "@/db/schema";
import { BAR_JURISDICTIONS, NCBE_ORG, validateBarCatalog } from "@/lib/bar/catalog";
import { recordError, valuesEqual, type RunContext } from "../store";

type CatalogJurisdiction = (typeof BAR_JURISDICTIONS)[number];

function jurisdictionValues(j: CatalogJurisdiction) {
  return {
    code: j.code,
    name: j.name,
    kind: j.kind,
    authorityName: j.authorityName,
    authorityUrl: j.authorityUrl,
    ubeStatus: "not_verified" as const,
    nextgenStatus: j.nextgenStatus,
    mpreRequired: j.mpreRequired,
    mpreMinimumScore: j.mpreMinimumScore,
    notes: j.notes,
    sourceUrl: j.sourceUrl,
    sourceOrganization: NCBE_ORG,
    retrievedOn: j.retrievedOn,
    verificationStatus: j.verified ? ("verified" as const) : ("unverified" as const),
    verifiedAt: j.verified ? new Date(`${j.retrievedOn}T00:00:00Z`) : null,
  };
}

function sameValues(
  prev: typeof barJurisdictions.$inferSelect,
  values: ReturnType<typeof jurisdictionValues>,
): boolean {
  return (Object.keys(values) as (keyof typeof values)[]).every((k) =>
    valuesEqual(prev[k], values[k]),
  );
}

/**
 * Publish the bar admission jurisdiction catalog (`src/lib/bar/catalog.ts`). The catalog in code
 * is the source of truth and was read from NCBE's jurisdiction pages; this job makes the table
 * match it. Re-running it changes nothing. A row that leaves the catalog is kept and reported,
 * never deleted.
 */
export async function runBarJurisdictionsJob(ctx: RunContext): Promise<Record<string, unknown>> {
  const problems = validateBarCatalog();
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "bar_catalog", message: p });
    return { published: false, problems };
  }
  ctx.counters.seen += BAR_JURISDICTIONS.length;
  if (ctx.dryRun) return { dryRun: true, jurisdictions: BAR_JURISDICTIONS.length };

  const existing = new Map((await ctx.db.select().from(barJurisdictions)).map((r) => [r.code, r]));
  const now = new Date();
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  for (const j of BAR_JURISDICTIONS) {
    const values = jurisdictionValues(j);
    const prev = existing.get(j.code);
    if (prev && sameValues(prev, values)) {
      unchanged++;
      continue;
    }
    const { code: _code, ...set } = values;
    await ctx.db
      .insert(barJurisdictions)
      .values(values)
      .onConflictDoUpdate({ target: barJurisdictions.code, set: { ...set, updatedAt: now } });
    if (prev) updated++;
    else inserted++;
  }
  ctx.counters.inserted += inserted;
  ctx.counters.updated += updated;
  ctx.counters.unchanged += unchanged;
  const codes = new Set(BAR_JURISDICTIONS.map((j) => j.code));
  const outsideCatalog = [...existing.keys()].filter((c) => !codes.has(c));
  return {
    published: true,
    jurisdictions: BAR_JURISDICTIONS.length,
    inserted,
    updated,
    unchanged,
    outsideCatalog,
  };
}
