import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { findCareer } from "@/lib/careers/catalog";
import type { CareerListItem } from "@/lib/careers/search";
import type {
  CareerFamily,
  CareerPathway,
  EducationMinimum,
  RequiresJd,
  RequiresLicense,
} from "@/lib/careers/types";
import { publicCached } from "@/lib/public-cache";

/*
 * Read models for the Legal Career Explorer. Careers are public reference data, so these
 * loaders use the owner connection. Only active careers are returned, and only VERIFIED labor
 * figures: anything else renders as "Not reported by an official source".
 */

type ListRow = {
  slug: string;
  title: string;
  family: CareerFamily;
  pathway: CareerPathway;
  short_description: string;
  education_minimum: EducationMinimum;
  requires_jd: RequiresJd;
  requires_license: RequiresLicense;
  career_settings: string[];
  area_slugs: string[];
  sort_order: number;
};

/** Every active career, with the area slugs it links to and search aliases from the catalog. */
async function listCareersUncached(): Promise<CareerListItem[]> {
  const r = await getDb().execute<ListRow>(sql`
    select c.slug, c.title, c.family, c.pathway, c.short_description, c.education_minimum,
      c.requires_jd, c.requires_license, c.career_settings, c.sort_order,
      coalesce(array_agg(a.slug order by a.slug) filter (where a.slug is not null), '{}') as area_slugs
    from legal_careers c
    left join legal_career_practice_areas l on l.career_id = c.id
    left join practice_areas a on a.id = l.practice_area_id and a.status = 'active'
    where c.status = 'active'
    group by c.id
    order by c.sort_order, c.title`);
  return r.rows.map((x) => ({
    slug: x.slug,
    title: x.title,
    family: x.family,
    pathway: x.pathway,
    shortDescription: x.short_description,
    educationMinimum: x.education_minimum,
    requiresJd: x.requires_jd,
    requiresLicense: x.requires_license,
    careerSettings: x.career_settings ?? [],
    areaSlugs: x.area_slugs ?? [],
    aliases: findCareer(x.slug)?.aliases ?? [],
    sortOrder: x.sort_order,
  }));
}

/** Areas of law that at least one active career links to, for the area filter. */
async function careerAreaOptionsUncached(): Promise<{ slug: string; name: string }[]> {
  const r = await getDb().execute<{ slug: string; name: string }>(sql`
    select distinct a.slug, a.name
    from legal_career_practice_areas l
    join legal_careers c on c.id = l.career_id and c.status = 'active'
    join practice_areas a on a.id = l.practice_area_id and a.status = 'active'
    order by a.name`);
  return r.rows;
}

export type CareerRow = {
  id: string;
  slug: string;
  title: string;
  family: CareerFamily;
  pathway: CareerPathway;
  short_description: string;
  overview: string;
  responsibilities: string[];
  example_day: string | null;
  employers: string[];
  industries: string[];
  education_minimum: EducationMinimum;
  requires_jd: RequiresJd;
  requires_license: RequiresLicense;
  other_degree: string | null;
  certification: string | null;
  experience: string | null;
  education_notes: string | null;
  licensing_notes: string | null;
  majors_note: string | null;
  law_courses: string[];
  clinics: string[];
  internships: string[];
  skills: string[];
  progression: string[];
  career_settings: string[];
  updated_at: string;
};

export type LaborRow = {
  soc_code: string;
  occupation_title: string;
  reference_period: string;
  median_annual_wage: number | null;
  outlook_percent: string | null;
  outlook_period: string | null;
  outlook_text: string | null;
  typical_entry_education: string | null;
  source_organization: string;
  source_url: string;
  retrieved_on: string;
  note: string | null;
};

export type CareerSourceRow = {
  organization: string;
  title: string;
  url: string;
  retrieved_on: string;
};

export type CareerAreaRow = { slug: string; name: string; short_description: string };
export type RelatedCareerRow = {
  slug: string;
  title: string;
  short_description: string;
  requires_jd: RequiresJd;
};
export type CareerSchoolRow = {
  school_slug: string;
  school_name: string;
  city: string | null;
  state: string | null;
  areas: string[];
};

async function careerRows(slugs: string[]): Promise<CareerRow[]> {
  if (!slugs.length) return [];
  const r = await getDb().execute<CareerRow>(sql`
    select id, slug, title, family, pathway, short_description, overview, responsibilities,
      example_day, employers, industries, education_minimum, requires_jd, requires_license,
      other_degree, certification, experience, education_notes, licensing_notes, majors_note,
      law_courses, clinics, internships, skills, progression, career_settings, updated_at::text
    from legal_careers
    where status = 'active' and slug in (${sql.join(
      slugs.map((s) => sql`${s}`),
      sql`, `,
    )})`);
  return r.rows;
}

/** The latest verified labor figure per career (by retrieval date, then reference period). */
async function laborFor(careerIds: string[]): Promise<Map<string, LaborRow>> {
  const out = new Map<string, LaborRow>();
  if (!careerIds.length) return out;
  const r = await getDb().execute<LaborRow & { career_id: string }>(sql`
    select distinct on (career_id) career_id, soc_code, occupation_title, reference_period,
      median_annual_wage, outlook_percent::text, outlook_period, outlook_text,
      typical_entry_education, source_organization, source_url, retrieved_on::text, note
    from legal_career_labor_statistics
    where verification_status = 'verified'
      and career_id in (${sql.join(
        careerIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    order by career_id, retrieved_on desc, reference_period desc`);
  for (const row of r.rows) {
    const { career_id, ...rest } = row;
    out.set(career_id, rest);
  }
  return out;
}

async function areasFor(careerIds: string[]): Promise<Map<string, CareerAreaRow[]>> {
  const out = new Map<string, CareerAreaRow[]>();
  if (!careerIds.length) return out;
  const r = await getDb().execute<CareerAreaRow & { career_id: string }>(sql`
    select l.career_id, a.slug, a.name, a.short_description
    from legal_career_practice_areas l
    join practice_areas a on a.id = l.practice_area_id and a.status = 'active'
    where l.career_id in (${sql.join(
      careerIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    order by a.name`);
  for (const { career_id, ...row } of r.rows)
    out.set(career_id, [...(out.get(career_id) ?? []), row]);
  return out;
}

export type CareerDetail = {
  career: CareerRow;
  aliases: string[];
  areas: CareerAreaRow[];
  related: RelatedCareerRow[];
  sources: CareerSourceRow[];
  labor: LaborRow | null;
  schools: CareerSchoolRow[];
  schoolTotal: number;
};

const SCHOOL_LIMIT = 40;

async function getCareerUncached(slug: string): Promise<CareerDetail | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const [career] = await careerRows([slug]);
  if (!career) return null;
  const db = getDb();
  const [areas, related, sources, labor, schools] = await Promise.all([
    areasFor([career.id]),
    db.execute<RelatedCareerRow>(sql`
      select c.slug, c.title, c.short_description, c.requires_jd
      from legal_career_relationships r
      join legal_careers c
        on c.id = case when r.career_id = ${career.id} then r.related_career_id else r.career_id end
      where (r.career_id = ${career.id} or r.related_career_id = ${career.id})
        and c.status = 'active'
      order by c.title`),
    db.execute<CareerSourceRow>(sql`
      select organization, title, url, retrieved_on::text
      from legal_career_sources where career_id = ${career.id}
      order by organization, title`),
    laborFor([career.id]),
    // Schools with VERIFIED program evidence in this career's areas (or their subareas).
    db.execute<CareerSchoolRow & { total: number }>(sql`
      with career_areas as (
        select a.id from legal_career_practice_areas l
        join practice_areas a on a.id = l.practice_area_id
        where l.career_id = ${career.id} and a.status = 'active'
      ), matched as (
        select s.slug as school_slug, s.name as school_name, s.city, s.state,
          array_agg(distinct pa.name order by pa.name) as areas
        from school_practice_area_evidence e
        join practice_areas pa on pa.id = e.practice_area_id
        join law_schools s on s.id = e.law_school_id
        where s.directory_status = 'active'
          and (pa.id in (select id from career_areas) or pa.parent_id in (select id from career_areas))
        group by s.slug, s.name, s.city, s.state
      )
      select *, (select count(*)::int from matched) as total
      from matched order by school_name limit ${SCHOOL_LIMIT}`),
  ]);
  return {
    career,
    aliases: findCareer(slug)?.aliases ?? [],
    areas: areas.get(career.id) ?? [],
    related: related.rows,
    sources: sources.rows,
    labor: labor.get(career.id) ?? null,
    schools: schools.rows.map(({ total: _t, ...s }) => s),
    schoolTotal: schools.rows[0]?.total ?? 0,
  };
}

export type CompareCareer = { career: CareerRow; labor: LaborRow | null; areas: CareerAreaRow[] };

/** Careers for side-by-side comparison, in the order requested. Unknown slugs are skipped. */
async function getCareersForCompareUncached(slugs: string[]): Promise<CompareCareer[]> {
  const rows = await careerRows(slugs);
  const ids = rows.map((r) => r.id);
  const [labor, areas] = await Promise.all([laborFor(ids), areasFor(ids)]);
  return slugs
    .map((s) => rows.find((r) => r.slug === s))
    .filter((r): r is CareerRow => !!r)
    .map((career) => ({
      career,
      labor: labor.get(career.id) ?? null,
      areas: areas.get(career.id) ?? [],
    }));
}

/** Counts for page leads. */
async function careerCountsUncached() {
  const r = await getDb().execute<{ total: number; non_jd: number; no_license: number }>(sql`
    select count(*)::int as total,
      count(*) filter (where requires_jd = 'not_required')::int as non_jd,
      count(*) filter (where requires_license = 'not_required')::int as no_license
    from legal_careers where status = 'active'`);
  return r.rows[0] ?? { total: 0, non_jd: 0, no_license: 0 };
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listCareers = publicCached("careers.listCareers", listCareersUncached);
export const careerAreaOptions = publicCached(
  "careers.careerAreaOptions",
  careerAreaOptionsUncached,
);
export const getCareer = publicCached("careers.getCareer", getCareerUncached);
export const getCareersForCompare = publicCached(
  "careers.getCareersForCompare",
  getCareersForCompareUncached,
);
export const careerCounts = publicCached("careers.careerCounts", careerCountsUncached);
