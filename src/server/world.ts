import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { publicCached } from "@/lib/public-cache";

export type WorldSchool = {
  id: string;
  wikidata_id: string;
  name: string;
  country_code: string | null;
  country_name: string;
  city: string | null;
  website_url: string | null;
  inception_year: number | null;
  dissolved_year: number | null;
  parent_name: string | null;
  source_url: string;
  source_license: string;
  retrieved_at: Date | string;
  last_seen_at: Date | string;
  matched_slug: string | null;
  matched_name: string | null;
  fact_count: number;
  state_bar_category: string | null;
  state_bar_note: string | null;
  state_bar_source: string | null;
};

export const STATE_BAR_LABELS: Record<string, string> = {
  jointly_accredited: "California: jointly accredited",
  state_accredited: "California: State Bar-accredited",
  unaccredited_correspondence: "California: registered, unaccredited (correspondence)",
  unaccredited_distance: "California: registered, unaccredited (distance-learning)",
  unaccredited_fixed_facility: "California: registered, unaccredited (fixed-facility)",
};

/** URL-safe form of a country name, e.g. "United Kingdom" → "united-kingdom". */
export function countrySlug(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      // The step above collapses every run to one "-", so at most one dash leads or trails.
      .replace(/^-|-$/g, "")
  );
}

const SELECT = sql`
  select w.id, w.wikidata_id, w.name, w.country_code, w.country_name, w.city, w.website_url,
    w.inception_year, w.dissolved_year, w.parent_name, w.source_url, w.source_license, w.retrieved_at, w.last_seen_at,
    l.slug as matched_slug, l.name as matched_name,
    sb.category as state_bar_category, sb.marker_note as state_bar_note, sb.source_url as state_bar_source,
    (select count(*)::int from world_school_facts f where f.world_school_id = w.id) as fact_count
  from world_law_schools w
  left join law_schools l on l.id = w.matched_law_school_id
  left join lateral (select category, marker_note, source_url from state_bar_schools
    where world_school_id = w.id order by last_seen_at desc limit 1) sb on true`;

async function worldSummaryUncached() {
  const r = await getDb().execute<{
    schools: number;
    countries: number;
    with_website: number;
    not_on_aba_list: number;
    with_facts: number;
    retrieved: Date | string | null;
  }>(sql`
    select count(*)::int as schools,
      count(distinct country_name)::int as countries,
      count(*) filter (where website_url is not null)::int as with_website,
      count(*) filter (where country_code = 'US' and matched_law_school_id is null)::int as not_on_aba_list,
      (select count(distinct world_school_id)::int from world_school_facts) as with_facts,
      max(retrieved_at) as retrieved
    from world_law_schools`);
  return r.rows[0]!;
}

async function listCountriesUncached() {
  const r = await getDb().execute<{
    country_name: string;
    country_code: string | null;
    schools: number;
    with_website: number;
    with_facts: number;
  }>(sql`
    select w.country_name, max(w.country_code) as country_code, count(*)::int as schools,
      count(*) filter (where w.website_url is not null)::int as with_website,
      count(distinct f.world_school_id)::int as with_facts
    from world_law_schools w
    left join world_school_facts f on f.world_school_id = w.id
    group by w.country_name
    order by (w.country_name = 'Country not stated'), w.country_name`);
  return r.rows.map((c) => ({ ...c, slug: countrySlug(c.country_name) }));
}

async function schoolsInCountryUncached(slug: string) {
  const countries = await listCountries();
  const country = countries.find((c) => c.slug === slug);
  if (!country) return null;
  const r = await getDb().execute<WorldSchool>(sql`
    ${SELECT} where w.country_name = ${country.country_name} order by w.name`);
  return { country, schools: r.rows };
}

async function searchWorldSchoolsUncached(q: string, limit = 60) {
  const escaped = q.replace(/[%_\\]/g, (c) => `\\${c}`);
  const like = `%${escaped}%`;
  const r = await getDb().execute<WorldSchool>(sql`
    ${SELECT}
    where w.name ilike ${like} or w.country_name ilike ${like} or coalesce(w.city, '') ilike ${like}
    order by w.country_name, w.name limit ${limit}`);
  return r.rows;
}

async function getWorldSchoolUncached(qid: string) {
  if (!/^Q\d+$/.test(qid)) return null;
  const r = await getDb().execute<WorldSchool>(sql`${SELECT} where w.wikidata_id = ${qid}`);
  const school = r.rows[0];
  if (!school) return null;
  const facts = await getDb().execute<{
    fact_key: string;
    value: string;
    evidence: string;
    source_url: string;
    retrieved_at: Date | string;
    reviewed_by: string;
  }>(sql`
    select fact_key, value, evidence, source_url, retrieved_at, reviewed_by
    from world_school_facts where world_school_id = ${school.id} order by fact_key`);
  return { school, facts: facts.rows };
}

export type StateBarSchool = {
  id: string;
  name: string;
  category: string;
  branch_note: string | null;
  marker_note: string | null;
  city: string | null;
  website_url: string | null;
  source_url: string;
  retrieved_at: Date | string;
  wikidata_id: string | null;
};

/** Schools the State Bar of California lists outside the ABA list, grouped as the Bar groups them. */
async function listStateBarSchoolsUncached() {
  const r = await getDb().execute<StateBarSchool>(sql`
    select s.id, s.name, s.category, s.branch_note, s.marker_note, s.city, s.website_url,
      s.source_url, s.retrieved_at, w.wikidata_id
    from state_bar_schools s left join world_law_schools w on w.id = s.world_school_id
    where s.jurisdiction = 'CA'
    order by array_position(array['jointly_accredited','state_accredited','unaccredited_correspondence','unaccredited_distance','unaccredited_fixed_facility'], s.category), s.name`);
  return r.rows;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const worldSummary = publicCached("world.worldSummary", worldSummaryUncached);
export const listCountries = publicCached("world.listCountries", listCountriesUncached);
export const schoolsInCountry = publicCached("world.schoolsInCountry", schoolsInCountryUncached);
export const searchWorldSchools = publicCached(
  "world.searchWorldSchools",
  searchWorldSchoolsUncached,
);
export const getWorldSchool = publicCached("world.getWorldSchool", getWorldSchoolUncached);
export const listStateBarSchools = publicCached(
  "world.listStateBarSchools",
  listStateBarSchoolsUncached,
);
