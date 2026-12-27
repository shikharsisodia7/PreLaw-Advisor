import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { NON_DEGREE_SERIES, normalizeMajor, rankMajorMatches } from "@/lib/taxonomy/cip";
import { normalizeAreaName } from "@/lib/taxonomy/practice-areas";
import { publicCached } from "@/lib/public-cache";

/*
 * Read models for the taxonomies. Every school ↔ area relationship returned here comes from
 * `school_practice_area_evidence`, which exposes verified evidence only.
 */

export type AreaSummary = {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  parent_id: string | null;
  parent_slug: string | null;
  featured: number;
  /** Schools with verified evidence for this area or any of its subareas. */
  school_count: number;
};

async function listAreasUncached(): Promise<AreaSummary[]> {
  const r = await getDb().execute<AreaSummary>(sql`
    select a.id, a.slug, a.name, a.short_description, a.parent_id, p.slug as parent_slug, a.featured,
      (select count(distinct e.law_school_id)::int
         from school_practice_area_evidence e
         join practice_areas x on x.id = e.practice_area_id
        where x.id = a.id or x.parent_id = a.id) as school_count
    from practice_areas a
    left join practice_areas p on p.id = a.parent_id
    where a.status = 'active'
    order by a.name`);
  return r.rows;
}

export type AreaGroup = AreaSummary & { children: AreaSummary[] };

export function groupAreas(areas: AreaSummary[]): AreaGroup[] {
  const top = areas.filter((a) => !a.parent_id);
  return top.map((a) => ({ ...a, children: areas.filter((c) => c.parent_id === a.id) }));
}

async function featuredAreasUncached(limit = 12): Promise<AreaSummary[]> {
  const all = await listAreas();
  return all
    .filter((a) => a.featured > 0)
    .sort((a, b) => a.featured - b.featured)
    .slice(0, limit);
}

export type AreaDetail = {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  overview: string | null;
  typical_work: string[];
  work_settings: string[];
  parent_id: string | null;
  updated_at: string;
};

export type AreaEvidence = {
  link_id: string;
  school_slug: string;
  school_name: string;
  city: string | null;
  state: string | null;
  area_slug: string;
  area_name: string;
  relationship_type: string;
  evidence_title: string;
  program_url: string | null;
  source_url: string | null;
  verified_at: string | null;
};

async function getAreaUncached(slug: string) {
  const db = getDb();
  const area = (
    await db.execute<AreaDetail>(sql`
      select id, slug, name, short_description, overview, typical_work, work_settings, parent_id,
        updated_at::text
      from practice_areas where slug = ${slug} and status = 'active' limit 1`)
  ).rows[0];
  if (!area) return null;
  const [parent, children, related, aliases, sources, evidence] = await Promise.all([
    area.parent_id
      ? db.execute<{ slug: string; name: string }>(
          sql`select slug, name from practice_areas where id = ${area.parent_id}`,
        )
      : Promise.resolve({ rows: [] as { slug: string; name: string }[] }),
    db.execute<{ slug: string; name: string; short_description: string }>(
      sql`select slug, name, short_description from practice_areas where parent_id = ${area.id} and status = 'active' order by name`,
    ),
    db.execute<{ slug: string; name: string; short_description: string }>(sql`
      select a.slug, a.name, a.short_description from practice_area_relationships r
      join practice_areas a on a.id = case when r.area_id = ${area.id} then r.related_area_id else r.area_id end
      where (r.area_id = ${area.id} or r.related_area_id = ${area.id}) and a.status = 'active'
      order by a.name`),
    db.execute<{ alias: string }>(
      sql`select alias from practice_area_aliases where practice_area_id = ${area.id} and alias <> ${area.name} order by alias`,
    ),
    db.execute<{ organization: string; title: string; url: string; retrieved_on: string }>(
      sql`select organization, title, url, retrieved_on::text from practice_area_sources where practice_area_id = ${area.id} order by organization, title`,
    ),
    db.execute<AreaEvidence>(sql`
      select e.link_id, s.slug as school_slug, s.name as school_name, s.city, s.state,
        a.slug as area_slug, a.name as area_name, e.relationship_type, e.evidence_title,
        e.program_url, e.source_url, e.verified_at::text
      from school_practice_area_evidence e
      join practice_areas a on a.id = e.practice_area_id
      join law_schools s on s.id = e.law_school_id
      where (a.id = ${area.id} or a.parent_id = ${area.id}) and s.directory_status = 'active'
      order by s.name, e.relationship_type, e.evidence_title`),
  ]);
  return {
    area,
    parent: parent.rows[0] ?? null,
    children: children.rows,
    related: related.rows,
    aliases: aliases.rows.map((a) => a.alias),
    sources: sources.rows,
    evidence: evidence.rows,
  };
}

/** Verified evidence for one school, for its Areas of Law section. */
async function areasForSchoolUncached(lawSchoolId: string): Promise<AreaEvidence[]> {
  const r = await getDb().execute<AreaEvidence>(sql`
    select e.link_id, s.slug as school_slug, s.name as school_name, s.city, s.state,
      a.slug as area_slug, a.name as area_name, e.relationship_type, e.evidence_title,
      e.program_url, e.source_url, e.verified_at::text
    from school_practice_area_evidence e
    join practice_areas a on a.id = e.practice_area_id
    join law_schools s on s.id = e.law_school_id
    where e.law_school_id = ${lawSchoolId}
    order by a.name, e.relationship_type, e.evidence_title`);
  return r.rows;
}

/**
 * Evidence for a set of schools and one area (with its subareas), for directory results. With
 * a program type, only evidence of that type is returned, matching the directory filter: a
 * search for intellectual property clinics shows the clinic, not an IP certificate.
 */
async function evidenceForSchoolsUncached(
  schoolIds: string[],
  areaSlug: string,
  programKind?: string,
): Promise<Map<string, AreaEvidence[]>> {
  const out = new Map<string, AreaEvidence[]>();
  if (!schoolIds.length) return out;
  const r = await getDb().execute<AreaEvidence & { law_school_id: string }>(sql`
    select e.law_school_id, e.link_id, s.slug as school_slug, s.name as school_name, s.city, s.state,
      a.slug as area_slug, a.name as area_name, e.relationship_type, e.evidence_title,
      e.program_url, e.source_url, e.verified_at::text
    from school_practice_area_evidence e
    join practice_areas a on a.id = e.practice_area_id
    left join practice_areas p on p.id = a.parent_id
    join law_schools s on s.id = e.law_school_id
    where (a.slug = ${areaSlug} or p.slug = ${areaSlug})
      ${programKind ? sql`and e.relationship_type = ${programKind}` : sql``}
      and e.law_school_id in (${sql.join(
        schoolIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    order by e.relationship_type, e.evidence_title`);
  for (const row of r.rows)
    out.set(row.law_school_id, [...(out.get(row.law_school_id) ?? []), row]);
  return out;
}

/** Resolve free text ("privacy law", "IP") to an area slug through names and aliases. */
async function resolveAreaSlugUncached(
  text: string,
): Promise<{ slug: string; name: string } | null> {
  const key = normalizeAreaName(text);
  if (!key) return null;
  const r = await getDb().execute<{ slug: string; name: string }>(sql`
    select a.slug, a.name from practice_area_aliases al
    join practice_areas a on a.id = al.practice_area_id
    where al.normalized = ${key} and a.status = 'active' limit 1`);
  return r.rows[0] ?? null;
}

// ── Program types ───────────────────────────────────────────────────────────

export type ProgramTypeRow = {
  key: string;
  name: string;
  plural_name: string;
  category: string;
  description: string;
  aba_relationship: string | null;
  sort_order: number;
  program_count: number;
  school_count: number;
};

async function listProgramTypesUncached(): Promise<ProgramTypeRow[]> {
  const r = await getDb().execute<ProgramTypeRow>(sql`
    select t.key, t.name, t.plural_name, t.category, t.description, t.aba_relationship, t.sort_order,
      count(p.id)::int as program_count, count(distinct p.law_school_id)::int as school_count
    from program_types t
    left join programs p on p.kind = t.key and p.verification_status = 'verified' and p.status = 'active'
    group by t.key order by t.sort_order`);
  return r.rows;
}

export type PairingRow = { degree_pairing: string; school_count: number };

async function listDegreePairingsUncached(): Promise<PairingRow[]> {
  const r = await getDb().execute<PairingRow>(sql`
    select degree_pairing, count(distinct law_school_id)::int as school_count
    from programs
    where kind = 'joint_degree' and degree_pairing is not null
      and verification_status = 'verified' and status = 'active'
    group by 1 order by 2 desc, 1`);
  return r.rows;
}

// ── Undergraduate fields ────────────────────────────────────────────────────

export type MajorResult = { code: string; title: string; level: number; series: string };

const NON_DEGREE = [...NON_DEGREE_SERIES];

/**
 * Search the CIP taxonomy. Runs in the database and returns at most `limit` rows, so the
 * full list is never sent to a browser.
 */
export async function searchMajors(query: string, limit = 12): Promise<MajorResult[]> {
  const q = query.trim().slice(0, 80);
  const norm = normalizeMajor(q);
  if (norm.length < 2) return [];
  const escaped = q.toLowerCase().replace(/[%_\\]/g, (c) => `\\${c}`);
  const like = `%${escaped}%`;
  const prefix = `${norm}%`;
  const r = await getDb().execute<{
    code: string;
    title: string;
    level: number;
    series: string;
    alias: string | null;
  }>(sql`
    select f.code, f.title, f.level::int, s.title as series, m.alias
    from cip_fields f
    join cip_fields s on s.code = f.series_code
    left join lateral (
      select a.alias from cip_field_aliases a
      where a.code = f.code and a.normalized like ${prefix} limit 1
    ) m on true
    where f.level in (4, 6)
      and f.series_code not in (${sql.join(
        NON_DEGREE.map((c) => sql`${c}`),
        sql`, `,
      )})
      and (f.search_text like ${like} or m.alias is not null)
    limit 80`);
  return rankMajorMatches(
    q,
    r.rows.map((x) => ({ ...x, alias: x.alias ?? undefined })),
  )
    .slice(0, limit)
    .map(({ code, title, level, series }) => ({ code, title, level, series }));
}

export type SeriesRow = { code: string; title: string; program_count: number };

async function listMajorSeriesUncached(): Promise<SeriesRow[]> {
  const r = await getDb().execute<SeriesRow>(sql`
    select s.code, s.title,
      (select count(*)::int from cip_fields f where f.series_code = s.code and f.level = 6) as program_count
    from cip_fields s
    where s.level = 2 and s.code not in (${sql.join(
      NON_DEGREE.map((c) => sql`${c}`),
      sql`, `,
    )})
    order by s.title`);
  return r.rows;
}

async function majorsInSeriesUncached(seriesCode: string) {
  if (!/^\d{2}$/.test(seriesCode) || NON_DEGREE_SERIES.has(seriesCode)) return null;
  const db = getDb();
  const series = (
    await db.execute<{ code: string; title: string }>(
      sql`select code, title from cip_fields where code = ${seriesCode} and level = 2`,
    )
  ).rows[0];
  if (!series) return null;
  const rows = await db.execute<{
    code: string;
    title: string;
    level: number;
    parent_code: string | null;
  }>(sql`
    select code, title, level::int, parent_code from cip_fields
    where series_code = ${seriesCode} and level in (4, 6) order by code`);
  const groups = rows.rows
    .filter((r) => r.level === 4)
    .map((g) => ({
      ...g,
      programs: rows.rows.filter((p) => p.level === 6 && p.parent_code === g.code),
    }));
  return { series, groups };
}

async function getMajorUncached(code: string): Promise<MajorResult | null> {
  if (!/^\d{2}\.\d{2}(\d{2})?$/.test(code)) return null;
  const r = await getDb().execute<MajorResult>(sql`
    select f.code, f.title, f.level::int, s.title as series
    from cip_fields f join cip_fields s on s.code = f.series_code where f.code = ${code}`);
  return r.rows[0] ?? null;
}

async function taxonomyCountsUncached() {
  const r = await getDb().execute<{
    areas: number;
    subareas: number;
    majors: number;
    links: number;
    linked_schools: number;
    programs: number;
  }>(sql`
    select
      (select count(*)::int from practice_areas where status = 'active') as areas,
      (select count(*)::int from practice_areas where status = 'active' and parent_id is not null) as subareas,
      (select count(*)::int from cip_fields where level = 6) as majors,
      (select count(*)::int from school_practice_area_evidence) as links,
      (select count(distinct law_school_id)::int from school_practice_area_evidence) as linked_schools,
      (select count(*)::int from programs where verification_status = 'verified' and status = 'active') as programs`);
  return r.rows[0]!;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listAreas = publicCached("taxonomy.listAreas", listAreasUncached);
export const featuredAreas = publicCached("taxonomy.featuredAreas", featuredAreasUncached);
export const getArea = publicCached("taxonomy.getArea", getAreaUncached);
export const areasForSchool = publicCached("taxonomy.areasForSchool", areasForSchoolUncached);
export const evidenceForSchools = publicCached(
  "taxonomy.evidenceForSchools",
  evidenceForSchoolsUncached,
);
export const resolveAreaSlug = publicCached("taxonomy.resolveAreaSlug", resolveAreaSlugUncached);
export const listProgramTypes = publicCached("taxonomy.listProgramTypes", listProgramTypesUncached);
export const listDegreePairings = publicCached(
  "taxonomy.listDegreePairings",
  listDegreePairingsUncached,
);
export const listMajorSeries = publicCached("taxonomy.listMajorSeries", listMajorSeriesUncached);
export const majorsInSeries = publicCached("taxonomy.majorsInSeries", majorsInSeriesUncached);
export const getMajor = publicCached("taxonomy.getMajor", getMajorUncached);
export const taxonomyCounts = publicCached("taxonomy.taxonomyCounts", taxonomyCountsUncached);
