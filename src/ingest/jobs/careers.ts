import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import {
  legalCareerLaborStatistics,
  legalCareerPracticeAreas,
  legalCareerRelationships,
  legalCareers,
  legalCareerSources,
  practiceAreas,
} from "@/db/schema";
import { LEGAL_CAREERS } from "@/lib/careers/catalog";
import { LABOR_FIGURES } from "@/lib/careers/labor";
import { CAREER_SOURCES, CAREERS_RETRIEVED_ON } from "@/lib/careers/sources";
import type { CareerSeed } from "@/lib/careers/types";
import { validateCareerCatalog } from "@/lib/careers/validate";
import { recordError, type RunContext } from "../store";
import { ordinal } from "@/lib/compare";

function careerValues(c: CareerSeed, i: number) {
  return {
    slug: c.slug,
    title: c.title,
    family: c.family,
    pathway: c.pathway,
    shortDescription: c.short,
    overview: c.overview,
    responsibilities: c.responsibilities,
    exampleDay: c.exampleDay,
    employers: c.employers,
    industries: c.industries,
    educationMinimum: c.educationMinimum,
    requiresJd: c.requiresJd,
    requiresLicense: c.requiresLicense,
    otherDegree: c.otherDegree ?? null,
    certification: c.certification ?? null,
    experience: c.experience ?? null,
    educationNotes: c.educationNotes,
    licensingNotes: c.licensingNotes,
    majorsNote: c.majorsNote,
    lawCourses: c.lawCourses,
    clinics: c.clinics,
    internships: c.internships,
    skills: c.skills,
    progression: c.progression,
    careerSettings: [...c.settings],
    status: "active" as const,
    sortOrder: (i + 1) * 10,
  };
}

/** One undirected relationship per pair of related careers (ids ordered, self-links dropped). */
function relatedPairs(
  careers: CareerSeed[],
  ids: Map<string, string>,
): Map<string, { careerId: string; relatedCareerId: string }> {
  const pairs = new Map<string, { careerId: string; relatedCareerId: string }>();
  for (const c of careers) {
    for (const r of c.related) {
      const [x, y] = [ids.get(c.slug)!, ids.get(r)!].sort(ordinal);
      if (x && y && x !== y) pairs.set(`${x}|${y}`, { careerId: x, relatedCareerId: y });
    }
  }
  return pairs;
}

/**
 * Publish the legal careers catalog (`src/lib/careers`) to the database. The catalog in code is
 * the source of truth; this job makes the database match it:
 *
 * - careers are upserted by slug; a career that leaves the catalog is RETIRED, never deleted;
 * - links to areas of law are made by practice-area slug;
 * - relationships are stored once per pair with career_id < related_career_id;
 * - sources are replaced for each published career;
 * - labor figures are upserted per (career, SOC code, reference period) as verified. A row the
 *   catalog no longer maps (a different occupation, or an older release) is marked superseded,
 *   so earlier figures stay in the history but are no longer shown.
 */
export async function runCareersJob(
  ctx: RunContext,
  opts: { careers?: CareerSeed[] } = {},
): Promise<Record<string, unknown>> {
  const careers = opts.careers ?? LEGAL_CAREERS;
  const problems = validateCareerCatalog(careers);
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "career_catalog", message: p });
    return { published: false, problems };
  }
  if (ctx.dryRun) {
    ctx.counters.seen += careers.length;
    return { dryRun: true, careers: careers.length };
  }

  const now = new Date();
  const areaRows = await ctx.db
    .select({ id: practiceAreas.id, slug: practiceAreas.slug })
    .from(practiceAreas)
    .where(eq(practiceAreas.status, "active"));
  const areaIds = new Map(areaRows.map((r) => [r.slug, r.id]));
  const missingAreas = new Set<string>();
  for (const c of careers) for (const a of c.areas) if (!areaIds.has(a)) missingAreas.add(a);
  for (const a of missingAreas)
    await recordError(ctx, {
      stage: "match",
      code: "unknown_practice_area",
      message: `Area of law ${a} is not published; run data:practice-areas first. Links to it were skipped.`,
    });

  const summary = await ctx.db.transaction(async (tx) => {
    const ids = new Map<string, string>();
    let inserted = 0;
    let updated = 0;
    for (const [i, c] of careers.entries()) {
      ctx.counters.seen++;
      const values = careerValues(c, i);
      const { slug: _slug, ...set } = values;
      const [row] = await tx
        .insert(legalCareers)
        .values(values)
        .onConflictDoUpdate({ target: legalCareers.slug, set: { ...set, updatedAt: now } })
        .returning({ id: legalCareers.id, inserted: sql<boolean>`(xmax = 0)` });
      ids.set(c.slug, row!.id);
      if (row!.inserted) inserted++;
      else updated++;
    }
    ctx.counters.inserted += inserted;
    ctx.counters.updated += updated;

    const retired = await tx
      .update(legalCareers)
      .set({ status: "retired", updatedAt: now })
      .where(
        and(
          notInArray(
            legalCareers.slug,
            careers.map((c) => c.slug),
          ),
          sql`${legalCareers.status} <> 'retired'`,
        ),
      )
      .returning({ slug: legalCareers.slug });

    const careerIds = [...ids.values()];

    // Links, relationships and sources carry no history of their own: replaced wholesale.
    await tx
      .delete(legalCareerPracticeAreas)
      .where(inArray(legalCareerPracticeAreas.careerId, careerIds));
    const areaLinks = careers.flatMap((c) =>
      [...new Set(c.areas)]
        .filter((a) => areaIds.has(a))
        .map((a) => ({ careerId: ids.get(c.slug)!, practiceAreaId: areaIds.get(a)! })),
    );
    if (areaLinks.length) await tx.insert(legalCareerPracticeAreas).values(areaLinks);

    await tx.delete(legalCareerRelationships).where(
      sql`${legalCareerRelationships.careerId} in (${sql.join(
        careerIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )}) or ${legalCareerRelationships.relatedCareerId} in (${sql.join(
        careerIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`,
    );
    const pairs = relatedPairs(careers, ids);
    if (pairs.size) await tx.insert(legalCareerRelationships).values([...pairs.values()]);

    await tx.delete(legalCareerSources).where(inArray(legalCareerSources.careerId, careerIds));
    const sourceRows = careers.flatMap((c) =>
      c.sources.map((k) => ({
        careerId: ids.get(c.slug)!,
        organization: CAREER_SOURCES[k].organization,
        title: CAREER_SOURCES[k].title,
        url: CAREER_SOURCES[k].url,
        retrievedOn: CAREERS_RETRIEVED_ON,
      })),
    );
    if (sourceRows.length)
      await tx.insert(legalCareerSources).values(sourceRows).onConflictDoNothing();

    // Labor figures: one verified row per mapped career and release.
    let laborRows = 0;
    const keep = new Set<string>();
    for (const c of careers) {
      if (!c.soc) continue;
      const f = LABOR_FIGURES[c.soc];
      const careerId = ids.get(c.slug)!;
      const note = [f.note, c.laborNote].filter(Boolean).join(" ");
      const values = {
        careerId,
        socCode: f.socCode,
        occupationTitle: f.occupationTitle,
        referencePeriod: f.referencePeriod,
        medianAnnualWage: f.medianAnnualWage,
        outlookPercent: f.outlookPercent,
        outlookPeriod: f.outlookPeriod,
        outlookText: f.outlookText,
        typicalEntryEducation: f.typicalEntryEducation,
        sourceOrganization: f.sourceOrganization,
        sourceUrl: f.sourceUrl,
        retrievedOn: f.retrievedOn,
        verificationStatus: "verified" as const,
        verifiedAt: now,
        note: note || null,
      };
      const { careerId: _c, socCode: _s, referencePeriod: _r, verifiedAt: _v, ...set } = values;
      await tx
        .insert(legalCareerLaborStatistics)
        .values(values)
        .onConflictDoUpdate({
          target: [
            legalCareerLaborStatistics.careerId,
            legalCareerLaborStatistics.socCode,
            legalCareerLaborStatistics.referencePeriod,
          ],
          set: {
            ...set,
            verifiedAt: sql`coalesce(${legalCareerLaborStatistics.verifiedAt}, ${now})`,
            updatedAt: now,
          },
        });
      keep.add(`${careerId}|${f.socCode}|${f.referencePeriod}`);
      laborRows++;
    }
    const current = await tx
      .select({
        id: legalCareerLaborStatistics.id,
        careerId: legalCareerLaborStatistics.careerId,
        socCode: legalCareerLaborStatistics.socCode,
        referencePeriod: legalCareerLaborStatistics.referencePeriod,
      })
      .from(legalCareerLaborStatistics)
      .where(
        and(
          inArray(legalCareerLaborStatistics.careerId, careerIds),
          eq(legalCareerLaborStatistics.verificationStatus, "verified"),
        ),
      );
    const stale = current
      .filter((r) => !keep.has(`${r.careerId}|${r.socCode}|${r.referencePeriod}`))
      .map((r) => r.id);
    if (stale.length)
      await tx
        .update(legalCareerLaborStatistics)
        .set({ verificationStatus: "superseded", updatedAt: now })
        .where(inArray(legalCareerLaborStatistics.id, stale));

    return {
      careers: careers.length,
      inserted,
      updated,
      retired: retired.map((r) => r.slug),
      areaLinks: areaLinks.length,
      relationships: pairs.size,
      sources: sourceRows.length,
      laborFigures: laborRows,
      laborSuperseded: stale.length,
      withoutLaborFigure: careers.filter((c) => !c.soc).map((c) => c.slug),
    };
  });

  return { published: true, ...summary, skippedAreas: [...missingAreas] };
}
