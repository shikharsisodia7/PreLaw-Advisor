import { eq, inArray, notInArray, sql } from "drizzle-orm";
import {
  practiceAreaAliases,
  practiceAreaRelationships,
  practiceAreas,
  practiceAreaSources,
  programTypes,
} from "@/db/schema";
import {
  AREA_SOURCES,
  normalizeAreaName,
  PRACTICE_AREAS,
  TAXONOMY_RETRIEVED_ON,
  validateCatalog,
} from "@/lib/taxonomy/practice-areas";
import { PROGRAM_TYPES } from "@/lib/taxonomy/program-types";
import { recordError, type RunContext } from "../store";
import { ordinal } from "@/lib/compare";

/**
 * Publish PreLaw Advisor's own taxonomies (areas of law and program types) from the catalog in
 * `src/lib/taxonomy`. The catalog in code is the source of truth; this job makes the database
 * match it. An area that leaves the catalog is retired, never deleted, so evidence and
 * applicant selections that point at it survive.
 */
export async function runTaxonomyJob(ctx: RunContext) {
  const problems = validateCatalog();
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "catalog", message: p });
    return { published: false, problems };
  }
  if (ctx.dryRun) {
    ctx.counters.seen += PRACTICE_AREAS.length + PROGRAM_TYPES.length;
    return { dryRun: true, areas: PRACTICE_AREAS.length, programTypes: PROGRAM_TYPES.length };
  }

  const db = ctx.db;
  const now = new Date();

  for (const t of PROGRAM_TYPES) {
    ctx.counters.seen++;
    const { key: _key, ...rest } = t;
    await db
      .insert(programTypes)
      .values(t)
      .onConflictDoUpdate({ target: programTypes.key, set: { ...rest, updatedAt: now } });
  }

  // Areas: parents first so children can reference them.
  const ordered = [...PRACTICE_AREAS].sort((a, b) => Number(!!a.parent) - Number(!!b.parent));
  const ids = new Map<string, string>();
  let order = 0;
  for (const a of ordered) {
    ctx.counters.seen++;
    order += 10;
    const values = {
      slug: a.slug,
      name: a.name,
      shortDescription: a.short,
      overview: a.overview,
      typicalWork: a.work,
      workSettings: a.settings,
      parentId: a.parent ? (ids.get(a.parent) ?? null) : null,
      status: "active",
      sortOrder: order,
      featured: a.featured ?? 0,
    };
    const { slug: _slug, ...set } = values;
    const [row] = await db
      .insert(practiceAreas)
      .values(values)
      .onConflictDoUpdate({ target: practiceAreas.slug, set: { ...set, updatedAt: now } })
      .returning({ id: practiceAreas.id });
    ids.set(a.slug, row!.id);
  }
  const slugs = PRACTICE_AREAS.map((a) => a.slug);
  const retired = await db
    .update(practiceAreas)
    .set({ status: "retired", updatedAt: now })
    .where(notInArray(practiceAreas.slug, slugs))
    .returning({ slug: practiceAreas.slug });

  // Aliases, relationships and sources are replaced wholesale: they carry no history of
  // their own and nothing references their ids.
  const areaIds = [...ids.values()];
  await db.delete(practiceAreaAliases).where(inArray(practiceAreaAliases.practiceAreaId, areaIds));
  const aliasRows = PRACTICE_AREAS.flatMap((a) =>
    [...new Set([a.name, ...(a.aliases ?? [])])].map((alias) => ({
      practiceAreaId: ids.get(a.slug)!,
      alias,
      normalized: normalizeAreaName(alias),
    })),
  ).filter((r) => r.normalized);
  const seen = new Set<string>();
  const uniqueAliases = aliasRows.filter((r) =>
    seen.has(r.normalized) ? false : (seen.add(r.normalized), true),
  );
  await db.insert(practiceAreaAliases).values(uniqueAliases).onConflictDoNothing();

  await db.delete(practiceAreaRelationships);
  const pairs = new Map<string, { areaId: string; relatedAreaId: string }>();
  for (const a of PRACTICE_AREAS) {
    for (const r of a.related ?? []) {
      const [x, y] = [ids.get(a.slug)!, ids.get(r)!].sort(ordinal);
      pairs.set(`${x}|${y}`, { areaId: x!, relatedAreaId: y! });
    }
  }
  if (pairs.size) await db.insert(practiceAreaRelationships).values([...pairs.values()]);

  await db.delete(practiceAreaSources).where(inArray(practiceAreaSources.practiceAreaId, areaIds));
  const sourceRows = PRACTICE_AREAS.flatMap((a) =>
    a.sources.map((k) => ({
      practiceAreaId: ids.get(a.slug)!,
      organization: AREA_SOURCES[k].organization,
      title: AREA_SOURCES[k].title,
      url: AREA_SOURCES[k].url,
      retrievedOn: TAXONOMY_RETRIEVED_ON,
    })),
  );
  await db.insert(practiceAreaSources).values(sourceRows).onConflictDoNothing();

  const total = Number(
    (
      await db.execute<{ n: string }>(
        sql`select count(*)::text as n from practice_areas where status = 'active'`,
      )
    ).rows[0]?.n ?? 0,
  );
  ctx.counters.updated += PRACTICE_AREAS.length;
  const subareas = PRACTICE_AREAS.filter((a) => a.parent).length;
  return {
    published: true,
    areas: total,
    topLevel: total - subareas,
    subareas,
    aliases: uniqueAliases.length,
    relationships: pairs.size,
    sources: sourceRows.length,
    programTypes: PROGRAM_TYPES.length,
    retired: retired.map((r) => r.slug),
  };
}

/** Area ids by slug, for jobs that attach evidence to the catalog. */
export async function loadAreaIds(db: RunContext["db"]): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: practiceAreas.id, slug: practiceAreas.slug })
    .from(practiceAreas)
    .where(eq(practiceAreas.status, "active"));
  return new Map(rows.map((r) => [r.slug, r.id]));
}
