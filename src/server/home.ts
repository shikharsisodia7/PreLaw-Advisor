import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { publicCached } from "@/lib/public-cache";

export type StateCount = { state: string; schools: number };
export type UpcomingDeadline = {
  slug: string;
  school: string;
  kind: string;
  label: string;
  on: string;
  binding: boolean | null;
  inferred: boolean;
};

/** Number of active ABA-listed schools in each state or territory. */
async function schoolsByStateUncached(): Promise<StateCount[]> {
  const r = await getDb().execute<{ state: string; schools: number }>(sql`
    select state, count(*)::int as schools from law_schools
    where directory_status = 'active' and state is not null group by state`);
  return r.rows;
}

/** Every school's latest published median LSAT, for the distribution chart. */
async function medianLsatsUncached(): Promise<{ values: number[]; year: number | null }> {
  const r = await getDb().execute<{ lsat_50: number; stats_year: number | null }>(sql`
    select lsat_50, stats_year from school_directory
    where directory_status = 'active' and lsat_50 is not null`);
  const years = r.rows.map((x) => x.stats_year).filter((y): y is number => y !== null);
  return {
    values: r.rows.map((x) => Number(x.lsat_50)),
    year: years.length ? Math.max(...years) : null,
  };
}

/**
 * The next verified application deadlines across all schools for the current cycle. Dates that
 * mark when an application opens are not deadlines and are left out.
 */
async function upcomingDeadlinesUncached(limit = 10): Promise<UpcomingDeadline[]> {
  const cycle = currentCycle();
  const r = await getDb().execute<{
    slug: string;
    name: string;
    kind: string;
    label: string;
    on: string;
    binding: boolean | null;
    notes: string | null;
  }>(sql`
    select * from (
      select distinct on (s.slug, d.kind, d.deadline_date) s.slug, s.name, d.kind::text as kind,
        d.label, d.deadline_date::text as "on", d.binding, d.notes
      from application_deadlines d
      join law_schools s on s.id = d.law_school_id
      join admissions_cycles c on c.id = d.cycle_id
      where c.label = ${cycle.label} and d.verification_status = 'verified'
        and d.kind::text not in ('application_open', 'seat_deposit', 'second_deposit', 'financial_aid', 'other')
        and d.deadline_date >= current_date and s.directory_status = 'active'
      order by s.slug, d.kind, d.deadline_date, d.updated_at desc
    ) u order by "on", name, kind limit ${limit}`);
  return r.rows.map((x) => ({
    slug: x.slug,
    school: x.name,
    kind: x.kind,
    label: x.label,
    on: x.on,
    binding: x.binding,
    inferred: !!x.notes && /without a year/i.test(x.notes),
  }));
}

export type HomeFacts = {
  schools: number;
  clinics: number;
  schoolsWithClinics: number;
  jointDegrees: number;
  areas: number;
  careers: number;
  opportunities: number;
  jurisdictions: number;
  worldSchools: number;
  scholarships: number;
};

/**
 * Live counts for the home page, each from published, verified records only. Nothing here is
 * typed in by hand; a count that cannot be read is left out of the page rather than guessed.
 */
async function homeFactsUncached(): Promise<HomeFacts> {
  const r = await getDb().execute<HomeFacts>(sql`
    select
      (select count(*)::int from law_schools where directory_status = 'active') as schools,
      (select count(*)::int from programs p join law_schools s on s.id = p.law_school_id
        where p.kind = 'clinic' and p.verification_status = 'verified' and p.status = 'active'
          and s.directory_status = 'active') as clinics,
      (select count(distinct p.law_school_id)::int from programs p
        join law_schools s on s.id = p.law_school_id
        where p.kind = 'clinic' and p.verification_status = 'verified' and p.status = 'active'
          and s.directory_status = 'active') as "schoolsWithClinics",
      (select count(*)::int from programs p join law_schools s on s.id = p.law_school_id
        where p.kind = 'joint_degree' and p.verification_status = 'verified' and p.status = 'active'
          and s.directory_status = 'active') as "jointDegrees",
      (select count(*)::int from practice_areas) as areas,
      (select count(*)::int from legal_careers) as careers,
      (select count(*)::int from legal_opportunities
        where publication_status = 'published' and verification_status = 'verified') as opportunities,
      (select count(*)::int from bar_jurisdictions) as jurisdictions,
      (select count(*)::int from world_law_schools) as "worldSchools",
      (select count(*)::int from external_scholarships
        where verification_status = 'verified') as scholarships`);
  return r.rows[0]!;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const schoolsByState = publicCached("home.schoolsByState", schoolsByStateUncached);
export const medianLsats = publicCached("home.medianLsats", medianLsatsUncached);
export const upcomingDeadlines = publicCached("home.upcomingDeadlines", upcomingDeadlinesUncached);
export const homeFacts = publicCached("home.homeFacts", homeFactsUncached);
