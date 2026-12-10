import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { statesInRegion } from "@/lib/geo";
import type { DirectoryFilters } from "@/lib/search-parse";
import { normalizeDegreePairing, PROGRAM_TYPE_KEYS } from "@/lib/taxonomy/program-types";

export const PAGE_SIZE = 24;

export const SORTS = {
  name: { label: "Name (A–Z)", col: "name", dir: "asc" },
  lsat_desc: { label: "Median LSAT (high to low)", col: "lsat_50", dir: "desc" },
  lsat_asc: { label: "Median LSAT (low to high)", col: "lsat_50", dir: "asc" },
  gpa_desc: { label: "Median GPA (high to low)", col: "gpa_50", dir: "desc" },
  gpa_asc: { label: "Median GPA (low to high)", col: "gpa_50", dir: "asc" },
  tuition_asc: { label: "Resident tuition (low to high)", col: "ft_resident_tuition", dir: "asc" },
  tuition_desc: {
    label: "Resident tuition (high to low)",
    col: "ft_resident_tuition",
    dir: "desc",
  },
  acceptance_desc: { label: "Acceptance rate (high to low)", col: "acceptance_rate", dir: "desc" },
  acceptance_asc: { label: "Acceptance rate (low to high)", col: "acceptance_rate", dir: "asc" },
  bar_desc: {
    label: "First-time bar passage (high to low)",
    col: "first_time_pass_pct",
    dir: "desc",
  },
  employment_desc: {
    label: "FT/LT bar-passage-required jobs (high to low)",
    col: "bar_req_ft_lt_pct",
    dir: "desc",
  },
  class_desc: {
    label: "First-year class size (large to small)",
    col: "first_year_enrollment",
    dir: "desc",
  },
  class_asc: {
    label: "First-year class size (small to large)",
    col: "first_year_enrollment",
    dir: "asc",
  },
} as const;
export type SortKey = keyof typeof SORTS;

/**
 * Directory filters: the natural-language parser's filters plus filters that only the explore
 * page sets (total J.D. enrollment from the ABA 509 enrollment table).
 */
export type ExploreFilters = DirectoryFilters & {
  /** Total J.D. enrollment, latest verified ABA 509 report. */
  jdMin?: number;
  jdMax?: number;
};

const num = z.coerce.number().finite();
const bool = z.enum(["1", "true"]).transform(() => true);

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(sp: SearchParams, k: string): string | undefined {
  return (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
}

function splitParam(v: string | string[] | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (v) return v.split(",");
  return [];
}

function stateCodesParam(sp: SearchParams, k: string): string[] {
  return splitParam(sp[k])
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]{2}$/.test(s));
}

const RANGES: [keyof ExploreFilters, number, number][] = [
  ["lsatMin", 120, 180],
  ["lsatMax", 120, 180],
  ["gpaMin", 0, 4.33],
  ["gpaMax", 0, 4.33],
  ["tuitionMin", 0, 200_000],
  ["tuitionMax", 0, 200_000],
  ["grantsPctMin", 0, 100],
  ["acceptanceMin", 0, 100],
  ["acceptanceMax", 0, 100],
  ["classMin", 0, 2000],
  ["classMax", 0, 2000],
  ["barPassMin", 0, 100],
  ["employmentPctMin", 0, 100],
  ["jdMin", 0, 5000],
  ["jdMax", 0, 5000],
];

function applySchoolParams(f: ExploreFilters, one: (k: string) => string | undefined): void {
  const region = one("region");
  if (region && ["Northeast", "Midwest", "South", "West", "Territories"].includes(region))
    f.region = region as DirectoryFilters["region"];
  const status = one("status");
  if (
    status &&
    ["aba_approved", "aba_provisional", "aba_probation", "aba_teach_out"].includes(status)
  )
    f.status = status as DirectoryFilters["status"];
  const type = one("type");
  if (type === "public" || type === "private") f.type = type;
  for (const k of ["partTime", "fullTime", "distance", "greReported", "earlyDecision"] as const) {
    if (bool.safeParse(one(k)).success) f[k] = true;
  }
}

function applyRangeParams(f: ExploreFilters, one: (k: string) => string | undefined): void {
  for (const [k, lo, hi] of RANGES) {
    const raw = one(k);
    if (raw === undefined || raw === "") continue;
    const p = num.safeParse(raw);
    if (p.success && p.data >= lo && p.data <= hi) (f as Record<string, unknown>)[k] = p.data;
  }
}

function applyProgramParams(f: ExploreFilters, one: (k: string) => string | undefined): void {
  const program = one("program")?.slice(0, 60).trim();
  if (program) f.program = program;
  const area = one("area")?.trim();
  if (area && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(area) && area.length <= 80) f.area = area;
  const kind = one("programKind")?.trim();
  if (kind && PROGRAM_TYPE_KEYS.has(kind)) f.programKind = kind;
  const pairing = one("pairing")?.trim();
  if (pairing) {
    const norm = normalizeDegreePairing(pairing);
    if (norm) f.pairing = norm;
  }
}

/** Parse URL search params into validated filters (unknown/invalid values are dropped). */
export function filtersFromParams(sp: Record<string, string | string[] | undefined>): {
  filters: ExploreFilters;
  sort: SortKey;
  page: number;
} {
  const one = (k: string) => firstParam(sp, k);
  const f: ExploreFilters = {};
  const q = one("q")?.slice(0, 120).trim();
  if (q) f.q = q;
  const states = stateCodesParam(sp, "state");
  if (states.length) f.states = states.slice(0, 10);
  applySchoolParams(f, one);
  applyRangeParams(f, one);
  applyProgramParams(f, one);
  const sortRaw = one("sort") ?? "name";
  const sort = (sortRaw in SORTS ? sortRaw : "name") as SortKey;
  const page = Math.max(1, Math.min(500, Number.parseInt(one("page") ?? "1", 10) || 1));
  return { filters: f, sort, page };
}

function paramEntry(k: string, v: ExploreFilters[keyof ExploreFilters]): [string, string] | null {
  if (v === undefined || v === null || v === "" || v === false) return null;
  if (Array.isArray(v)) return v.length ? [k === "states" ? "state" : k, v.join(",")] : null;
  return [k, v === true ? "1" : String(v)];
}

export function filtersToParams(
  f: ExploreFilters,
  extra: Record<string, string | undefined> = {},
): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    const entry = paramEntry(k, v);
    if (entry) p.set(entry[0], entry[1]);
  }
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  return p.toString();
}

/** The latest verified total J.D. enrollment, joined beside each directory row as `en`. */
const FROM = sql`school_directory d LEFT JOIN LATERAL (
  SELECT e.total_jd, e.report_year AS enrollment_year FROM enrollment_statistics e
  WHERE e.law_school_id = d.id AND e.verification_status = 'verified'
  ORDER BY e.report_year DESC LIMIT 1) en ON true`;

function textClauses(f: ExploreFilters, w: SQL[]): void {
  if (f.q) {
    const escaped = f.q.replace(/[%_\\]/g, (c) => `\\${c}`);
    const like = `%${escaped}%`;
    w.push(
      sql`(to_tsvector('english', coalesce(d.search_text, '')) @@ plainto_tsquery('english', ${f.q}) OR d.search_text ILIKE ${like})`,
    );
  }
}

function stateClauses(f: ExploreFilters, w: SQL[]): void {
  const states = new Set(f.states ?? []);
  if (f.region) {
    const inRegion = statesInRegion(f.region);
    if (states.size) {
      for (const s of states) if (!inRegion.includes(s)) states.delete(s);
      if (!states.size) w.push(sql`false`);
    } else inRegion.forEach((s) => states.add(s));
  }
  if (states.size)
    w.push(
      sql`d.state IN (${sql.join(
        [...states].map((s) => sql`${s}`),
        sql`, `,
      )})`,
    );
}

function flagClauses(f: ExploreFilters, w: SQL[], cycle: string): void {
  if (f.status) w.push(sql`d.accreditation_status = ${f.status}`);
  if (f.type) w.push(sql`d.institution_type = ${f.type}`);
  if (f.partTime) w.push(sql`d.offers_part_time = true`);
  if (f.fullTime) w.push(sql`d.offers_full_time = true`);
  if (f.distance) w.push(sql`d.offers_distance_jd = true`);
  if (f.greReported) w.push(sql`coalesce(d.gre_enrollees, 0) > 0`);
  if (f.earlyDecision) {
    w.push(sql`EXISTS (SELECT 1 FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
      WHERE ad.law_school_id = d.id AND c.label = ${cycle} AND ad.kind IN ('early_decision','early_decision_2') AND ad.verification_status = 'verified')`);
  }
}

function admissionsRangeClauses(f: ExploreFilters, w: SQL[]): void {
  if (f.lsatMin !== undefined) w.push(sql`d.lsat_50 >= ${f.lsatMin}`);
  if (f.lsatMax !== undefined) w.push(sql`d.lsat_50 <= ${f.lsatMax}`);
  if (f.gpaMin !== undefined) w.push(sql`d.gpa_50 >= ${f.gpaMin}`);
  if (f.gpaMax !== undefined) w.push(sql`d.gpa_50 <= ${f.gpaMax}`);
  if (f.tuitionMin !== undefined) w.push(sql`d.ft_resident_tuition >= ${f.tuitionMin}`);
  if (f.tuitionMax !== undefined) w.push(sql`d.ft_resident_tuition <= ${f.tuitionMax}`);
  if (f.grantsPctMin !== undefined) w.push(sql`d.receiving_grants_pct >= ${f.grantsPctMin}`);
}

function outcomeRangeClauses(f: ExploreFilters, w: SQL[]): void {
  if (f.acceptanceMin !== undefined) w.push(sql`d.acceptance_rate >= ${f.acceptanceMin}`);
  if (f.acceptanceMax !== undefined) w.push(sql`d.acceptance_rate <= ${f.acceptanceMax}`);
  if (f.classMin !== undefined) w.push(sql`d.first_year_enrollment >= ${f.classMin}`);
  if (f.classMax !== undefined) w.push(sql`d.first_year_enrollment <= ${f.classMax}`);
  if (f.barPassMin !== undefined) w.push(sql`d.first_time_pass_pct >= ${f.barPassMin}`);
  if (f.employmentPctMin !== undefined) w.push(sql`d.bar_req_ft_lt_pct >= ${f.employmentPctMin}`);
  if (f.jdMin !== undefined) w.push(sql`en.total_jd >= ${f.jdMin}`);
  if (f.jdMax !== undefined) w.push(sql`en.total_jd <= ${f.jdMax}`);
}

function programClauses(f: ExploreFilters, w: SQL[]): void {
  if (f.program) {
    w.push(sql`EXISTS (SELECT 1 FROM programs p WHERE p.law_school_id = d.id AND p.verification_status = 'verified' AND p.status = 'active'
      AND to_tsvector('english', p.name || ' ' || coalesce(p.description, '')) @@ plainto_tsquery('english', ${f.program}))`);
  }
  if (f.area) {
    // Verified evidence only, in the area itself or one of its subareas. With a program type,
    // the evidence must be a program of that type ("an intellectual property clinic"), not an
    // IP certificate at a school that also has some unrelated clinic.
    const kindFilter = f.programKind ? sql`AND e.relationship_type = ${f.programKind}` : sql``;
    w.push(sql`EXISTS (SELECT 1 FROM school_practice_area_evidence e
      JOIN practice_areas a ON a.id = e.practice_area_id
      LEFT JOIN practice_areas pa ON pa.id = a.parent_id
      WHERE e.law_school_id = d.id AND (a.slug = ${f.area} OR pa.slug = ${f.area})
      ${kindFilter})`);
  }
  if (f.programKind && !f.area) {
    w.push(sql`EXISTS (SELECT 1 FROM programs p WHERE p.law_school_id = d.id AND p.kind = ${f.programKind}
      AND p.verification_status = 'verified' AND p.status = 'active')`);
  }
  if (f.pairing) {
    w.push(sql`EXISTS (SELECT 1 FROM programs p WHERE p.law_school_id = d.id AND p.kind = 'joint_degree'
      AND p.degree_pairing = ${f.pairing} AND p.verification_status = 'verified' AND p.status = 'active')`);
  }
}

function whereClauses(f: ExploreFilters): SQL[] {
  const w: SQL[] = [sql`d.directory_status = 'active'`];
  const cycle = currentCycle().label;
  textClauses(f, w);
  stateClauses(f, w);
  flagClauses(f, w, cycle);
  admissionsRangeClauses(f, w);
  outcomeRangeClauses(f, w);
  programClauses(f, w);
  return w;
}

export type DirectoryRow = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  institution_type: string | null;
  accreditation_status: string;
  offers_part_time: boolean | null;
  offers_distance_jd: boolean | null;
  stats_year: number | null;
  applications: number | null;
  acceptance_rate: string | null;
  first_year_enrollment: number | null;
  lsat_25: number | null;
  lsat_50: number | null;
  lsat_75: number | null;
  gpa_25: string | null;
  gpa_50: string | null;
  gpa_75: string | null;
  gre_enrollees: number | null;
  tuition_year: string | null;
  ft_resident_tuition: string | null;
  ft_nonresident_tuition: string | null;
  ft_resident_per_credit: string | null;
  receiving_grants_pct: string | null;
  first_time_pass_pct: string | null;
  bar_year: number | null;
  bar_class: number | null;
  bar_req_ft_lt_pct: string | null;
  employment_class: number | null;
  total_jd: number | null;
  enrollment_year: number | null;
};

export async function searchDirectory(f: ExploreFilters, sort: SortKey, page: number) {
  const db = getDb();
  const where = sql.join(whereClauses(f), sql` AND `);
  const s = SORTS[sort];
  const order = sql.raw(`d.${s.col} ${s.dir === "asc" ? "ASC" : "DESC"} NULLS LAST, d.name ASC`);
  const offset = (page - 1) * PAGE_SIZE;
  const [rows, count] = await Promise.all([
    db.execute<DirectoryRow>(sql`
      SELECT d.id, d.slug, d.name, d.city, d.state, d.institution_type, d.accreditation_status, d.offers_part_time, d.offers_distance_jd,
        d.stats_year, d.applications, d.acceptance_rate, d.first_year_enrollment, d.lsat_25, d.lsat_50, d.lsat_75,
        d.gpa_25, d.gpa_50, d.gpa_75, d.gre_enrollees, d.tuition_year, d.ft_resident_tuition, d.ft_nonresident_tuition, d.ft_resident_per_credit,
        d.receiving_grants_pct, d.first_time_pass_pct, d.bar_year, d.bar_class, d.bar_req_ft_lt_pct, d.employment_class,
        en.total_jd, en.enrollment_year
      FROM ${FROM} WHERE ${where} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${offset}`),
    db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${FROM} WHERE ${where}`),
  ]);
  return { rows: rows.rows, total: Number(count.rows[0]?.n ?? 0) };
}

/** How many schools matching the filters are in each state or territory (for the map view). */
export async function directoryStateCounts(f: ExploreFilters) {
  const where = sql.join(whereClauses(f), sql` AND `);
  const r = await getDb().execute<{ state: string; schools: number }>(sql`
    SELECT d.state, count(*)::int AS schools FROM ${FROM}
    WHERE ${where} AND d.state IS NOT NULL GROUP BY d.state ORDER BY d.state`);
  return r.rows;
}

/** Facet counts shown next to filters so users see how much verified data each covers. */
export async function directoryFacets() {
  const db = getDb();
  const cycle = currentCycle().label;
  const r = await db.execute<{
    total: string;
    part_time: string;
    distance: string;
    gre: string;
    ed_verified: string;
    public: string;
    private: string;
    provisional: string;
  }>(sql`
    SELECT count(*)::text AS total,
      count(*) FILTER (WHERE offers_part_time)::text AS part_time,
      count(*) FILTER (WHERE offers_distance_jd)::text AS distance,
      count(*) FILTER (WHERE coalesce(gre_enrollees,0) > 0)::text AS gre,
      (SELECT count(DISTINCT ad.law_school_id) FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
        WHERE c.label = ${cycle} AND ad.kind IN ('early_decision','early_decision_2') AND ad.verification_status = 'verified')::text AS ed_verified,
      count(*) FILTER (WHERE institution_type = 'public')::text AS public,
      count(*) FILTER (WHERE institution_type = 'private')::text AS private,
      count(*) FILTER (WHERE accreditation_status = 'aba_provisional')::text AS provisional
    FROM school_directory WHERE directory_status = 'active'`);
  const x = r.rows[0]!;
  const areas = await db.execute<{
    slug: string;
    name: string;
    indent: boolean;
    schools: number;
  }>(sql`
    SELECT a.slug, a.name, a.parent_id IS NOT NULL AS indent,
      (SELECT count(DISTINCT e.law_school_id)::int FROM school_practice_area_evidence e
        JOIN practice_areas x ON x.id = e.practice_area_id
        WHERE x.id = a.id OR x.parent_id = a.id) AS schools
    FROM practice_areas a LEFT JOIN practice_areas p ON p.id = a.parent_id
    WHERE a.status = 'active'
    ORDER BY coalesce(p.name, a.name), a.parent_id IS NOT NULL, a.name`);
  const kinds = await db.execute<{ key: string; plural_name: string; schools: number }>(sql`
    SELECT t.key, t.plural_name, count(DISTINCT p.law_school_id)::int AS schools
    FROM program_types t JOIN programs p ON p.kind = t.key
    WHERE p.verification_status = 'verified' AND p.status = 'active'
    GROUP BY t.key ORDER BY t.sort_order`);
  const pairings = await db.execute<{ pairing: string; schools: number }>(sql`
    SELECT degree_pairing AS pairing, count(DISTINCT law_school_id)::int AS schools
    FROM programs WHERE kind = 'joint_degree' AND degree_pairing IS NOT NULL
      AND verification_status = 'verified' AND status = 'active'
    GROUP BY 1 HAVING count(DISTINCT law_school_id) >= 2 ORDER BY 2 DESC, 1`);
  const states = await db.execute<{ state: string; n: string }>(
    sql`SELECT state, count(*)::text AS n FROM law_schools WHERE directory_status = 'active' AND state IS NOT NULL GROUP BY state ORDER BY state`,
  );
  return {
    total: Number(x.total),
    partTime: Number(x.part_time),
    distance: Number(x.distance),
    gre: Number(x.gre),
    edVerified: Number(x.ed_verified),
    public: Number(x.public),
    private: Number(x.private),
    provisional: Number(x.provisional),
    states: states.rows.map((s) => ({ state: s.state, count: Number(s.n) })),
    cycle,
    areaNames: areas.rows,
    kinds: kinds.rows,
    pairings: pairings.rows,
  };
}
