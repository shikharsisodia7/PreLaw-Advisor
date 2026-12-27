import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { statesInRegion } from "@/lib/geo";
import type { DirectoryFilters } from "@/lib/search-parse";
import { normalizeDegreePairing, PROGRAM_TYPE_KEYS } from "@/lib/taxonomy/program-types";
import { isShareGroup, SHARE_GROUP_LABELS, type ShareGroup } from "@/lib/demographic-groups";
import { publicCached } from "@/lib/public-cache";

export const PAGE_SIZE = 24;

export const SORTS = {
  /** Text-search relevance; only offered when there is text to match, otherwise name order. */
  relevance: { label: "Best match", col: "name", dir: "asc" },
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
  /** Full-time faculty count, latest verified ABA 509 report. */
  facultyMin?: number;
  facultyMax?: number;
  /** Students who transferred in, latest verified ABA 509 report. */
  transfersInMin?: number;
  transfersInMax?: number;
  /**
   * The chosen group's share of all J.D. students in the school's latest verified 509 enrollment
   * report. PreLaw Advisor's arithmetic (group ÷ all J.D. students), as on the school page. Set
   * only together with a range; a range without a group means people of color.
   */
  demoGroup?: ShareGroup;
  demoPctMin?: number;
  demoPctMax?: number;
  /** A verified regular or final deadline for the current cycle on or after this date (YYYY-MM-DD). */
  deadlineFrom?: string;
  /** Treat `q` as words to match, not as a sentence to read into filters (`nl=0`). */
  literal?: boolean;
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
  ["facultyMin", 0, 1000],
  ["facultyMax", 0, 1000],
  ["transfersInMin", 0, 1000],
  ["transfersInMax", 0, 1000],
  ["demoPctMin", 0, 100],
  ["demoPctMax", 0, 100],
  ["feeMax", 0, 1000],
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
  for (const k of [
    "partTime",
    "fullTime",
    "distance",
    "greReported",
    "earlyDecision",
    "rolling",
  ] as const) {
    if (bool.safeParse(one(k)).success) f[k] = true;
  }
  const test = one("acceptsTest");
  if (test === "gre" || test === "jd_next") f.acceptsTest = test;
  const from = one("deadlineFrom");
  if (from && isDateOnly(from)) f.deadlineFrom = from;
  if (one("nl") === "0") f.literal = true;
}

/** A real calendar date written YYYY-MM-DD. Compared as a date-only value, never through UTC. */
function isDateOnly(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= days;
}

function applyRangeParams(f: ExploreFilters, one: (k: string) => string | undefined): void {
  for (const [k, lo, hi] of RANGES) {
    const raw = one(k);
    if (raw === undefined || raw === "") continue;
    const p = num.safeParse(raw);
    if (p.success && p.data >= lo && p.data <= hi) (f as Record<string, unknown>)[k] = p.data;
  }
}

/**
 * The share filter needs a group and a range. A range alone means people of color, and the
 * older `pocPctMin`/`pocPctMax` links still work. A group with no range filters nothing and
 * is dropped.
 */
function applyDemographicParams(f: ExploreFilters, one: (k: string) => string | undefined): void {
  if (f.demoPctMin === undefined && f.demoPctMax === undefined) {
    const legacy: ExploreFilters = {};
    const oldKeys: Record<string, string> = { demoPctMin: "pocPctMin", demoPctMax: "pocPctMax" };
    applyRangeParams(legacy, (k) => (k in oldKeys ? one(oldKeys[k]!) : undefined));
    if (legacy.demoPctMin !== undefined) f.demoPctMin = legacy.demoPctMin;
    if (legacy.demoPctMax !== undefined) f.demoPctMax = legacy.demoPctMax;
  }
  if (f.demoPctMin === undefined && f.demoPctMax === undefined) return;
  const group = one("demoGroup");
  f.demoGroup = isShareGroup(group) ? group : "people_of_color";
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
  applyDemographicParams(f, one);
  applyProgramParams(f, one);
  // With text to match, results default to relevance; otherwise to name order.
  const sortRaw = one("sort") ?? (f.q ? "relevance" : "name");
  const sort = (sortRaw in SORTS ? sortRaw : "name") as SortKey;
  const page = Math.max(1, Math.min(500, Number.parseInt(one("page") ?? "1", 10) || 1));
  return { filters: f, sort, page };
}

function paramEntry(k: string, v: ExploreFilters[keyof ExploreFilters]): [string, string] | null {
  if (v === undefined || v === null || v === "" || v === false) return null;
  if (k === "literal") return ["nl", "0"];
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

/**
 * The chosen group's share of all J.D. students in the school's latest verified 509 enrollment
 * report (`demo.share_pct`). The report year is fixed by the all-students row, so a group missing
 * from that report is unknown rather than read from an older one. Women come from the gender
 * column of the all-students row; every other group from its own row.
 */
export function demographicShareJoin(group: ShareGroup): SQL {
  const share =
    group === "women"
      ? sql`round(100.0 * al.women / nullif(al.total, 0), 1)`
      : sql`round(100.0 * g.total / nullif(al.total, 0), 1)`;
  const groupRow =
    group === "women"
      ? sql``
      : sql`LEFT JOIN enrollment_demographics g ON g.law_school_id = al.law_school_id
    AND g.report_year = al.report_year AND g."group" = ${group} AND g.verification_status = 'verified'`;
  return sql`LEFT JOIN LATERAL (
  SELECT ${share} AS share_pct, al.report_year AS share_year
  FROM enrollment_demographics al ${groupRow}
  WHERE al.law_school_id = d.id AND al."group" = 'total' AND al.verification_status = 'verified'
  ORDER BY al.report_year DESC LIMIT 1) demo ON true`;
}

/**
 * Beside each directory row: the latest verified total J.D. enrollment (`en`), full-time faculty
 * (`fac`) and transfers in (`tr`), each from its own latest verified ABA 509 report, and, when
 * the share filter is set, the chosen group's share (`demo`). A report with no value leaves the
 * column null.
 */
export function fromFor(f: ExploreFilters): SQL {
  const demo =
    f.demoPctMin !== undefined || f.demoPctMax !== undefined
      ? demographicShareJoin(f.demoGroup ?? "people_of_color")
      : sql``;
  return sql`school_directory d LEFT JOIN LATERAL (
  SELECT e.total_jd, e.report_year AS enrollment_year FROM enrollment_statistics e
  WHERE e.law_school_id = d.id AND e.verification_status = 'verified'
  ORDER BY e.report_year DESC LIMIT 1) en ON true
  LEFT JOIN LATERAL (
  SELECT f.full_time_faculty FROM faculty_statistics f
  WHERE f.law_school_id = d.id AND f.verification_status = 'verified'
  ORDER BY f.report_year DESC LIMIT 1) fac ON true
  LEFT JOIN LATERAL (
  SELECT t.transfers_in FROM transfer_statistics t
  WHERE t.law_school_id = d.id AND t.verification_status = 'verified'
  ORDER BY t.report_year DESC LIMIT 1) tr ON true
  ${demo}`;
}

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
  if (f.rolling) {
    w.push(sql`EXISTS (SELECT 1 FROM school_coverage_states s JOIN admissions_cycles c ON c.id = s.cycle_id
      WHERE s.law_school_id = d.id AND c.label = ${cycle} AND s.dimension = 'applicationDeadline'
      AND s.state = 'verified_rolling_no_fixed_deadline')`);
  }
  if (f.acceptsTest) {
    w.push(sql`EXISTS (SELECT 1 FROM test_policies t JOIN admissions_cycles c ON c.id = t.cycle_id
      WHERE t.law_school_id = d.id AND c.label = ${cycle} AND t.test = ${f.acceptsTest}
      AND t.accepted = true AND t.verification_status = 'verified')`);
  }
  if (f.deadlineFrom) {
    w.push(sql`EXISTS (SELECT 1 FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
      WHERE ad.law_school_id = d.id AND c.label = ${cycle} AND ad.kind IN ('regular','final')
      AND ad.verification_status = 'verified' AND ad.deadline_date >= ${f.deadlineFrom}::date)`);
  }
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
  if (f.feeMax !== undefined) w.push(sql`d.aba_reported_fee <= ${f.feeMax}`);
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

function studentBodyClauses(f: ExploreFilters, w: SQL[]): void {
  if (f.facultyMin !== undefined) w.push(sql`fac.full_time_faculty >= ${f.facultyMin}`);
  if (f.facultyMax !== undefined) w.push(sql`fac.full_time_faculty <= ${f.facultyMax}`);
  if (f.transfersInMin !== undefined) w.push(sql`tr.transfers_in >= ${f.transfersInMin}`);
  if (f.transfersInMax !== undefined) w.push(sql`tr.transfers_in <= ${f.transfersInMax}`);
  if (f.demoPctMin !== undefined) w.push(sql`demo.share_pct >= ${f.demoPctMin}`);
  if (f.demoPctMax !== undefined) w.push(sql`demo.share_pct <= ${f.demoPctMax}`);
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

export function whereClauses(f: ExploreFilters): SQL[] {
  const w: SQL[] = [sql`d.directory_status = 'active'`];
  const cycle = currentCycle().label;
  textClauses(f, w);
  stateClauses(f, w);
  flagClauses(f, w, cycle);
  admissionsRangeClauses(f, w);
  outcomeRangeClauses(f, w);
  studentBodyClauses(f, w);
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

/**
 * Relevance for a text search: an exact name, then a name that starts with the words, then a
 * name containing them, then full-text rank over name, aliases, city and state. A
 * school named for a place comes before a school that is merely located there. This orders
 * search matches only; it says nothing about the schools themselves.
 */
function relevanceOrder(q: string): SQL {
  const escaped = q.replace(/[%_\\]/g, (c) => `\\${c}`);
  const prefix = escaped + "%";
  const anywhere = "%" + escaped + "%";
  return sql`(lower(d.name) = lower(${q})) DESC, (d.name ILIKE ${prefix}) DESC,
    (d.name ILIKE ${anywhere}) DESC,
    ts_rank(to_tsvector('english', coalesce(d.search_text, '')), plainto_tsquery('english', ${q})) DESC,
    d.name ASC`;
}

function orderFor(f: ExploreFilters, sort: SortKey): SQL {
  if (sort === "relevance" && f.q) return relevanceOrder(f.q);
  const s = SORTS[sort];
  return sql.raw(`d.${s.col} ${s.dir === "asc" ? "ASC" : "DESC"} NULLS LAST, d.name ASC`);
}

async function searchDirectoryUncached(f: ExploreFilters, sort: SortKey, page: number) {
  const db = getDb();
  const where = sql.join(whereClauses(f), sql` AND `);
  const order = orderFor(f, sort);
  const offset = (page - 1) * PAGE_SIZE;
  const from = fromFor(f);
  const [rows, count] = await Promise.all([
    db.execute<DirectoryRow>(sql`
      SELECT d.id, d.slug, d.name, d.city, d.state, d.institution_type, d.accreditation_status, d.offers_part_time, d.offers_distance_jd,
        d.stats_year, d.applications, d.acceptance_rate, d.first_year_enrollment, d.lsat_25, d.lsat_50, d.lsat_75,
        d.gpa_25, d.gpa_50, d.gpa_75, d.gre_enrollees, d.tuition_year, d.ft_resident_tuition, d.ft_nonresident_tuition, d.ft_resident_per_credit,
        d.receiving_grants_pct, d.first_time_pass_pct, d.bar_year, d.bar_class, d.bar_req_ft_lt_pct, d.employment_class,
        en.total_jd, en.enrollment_year
      FROM ${from} WHERE ${where} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${offset}`),
    db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${from} WHERE ${where}`),
  ]);
  return { rows: rows.rows, total: Number(count.rows[0]?.n ?? 0) };
}

/**
 * Filters that can only match a school with a reported value. For each, `missing` is true for a
 * school that has no value, so it is neither a match nor a failure. `perCredit` counts the
 * subset that publishes only a per-credit tuition rate.
 */
type UnknownSpec = {
  keys: (keyof ExploreFilters)[];
  /** "no reported median LSAT": completes "N schools with …". */
  label: string | ((f: ExploreFilters) => string);
  missing: (cycle: string, f: ExploreFilters) => SQL;
  detail?: { label: readonly [string, string]; where: (cycle: string) => SQL };
};

const noPrograms = sql`NOT EXISTS (SELECT 1 FROM programs p WHERE p.law_school_id = d.id
  AND p.verification_status = 'verified' AND p.status = 'active')`;

const UNKNOWN_SPECS: UnknownSpec[] = [
  {
    keys: ["type"],
    label: "no reported institution type",
    missing: () => sql`d.institution_type IS NULL`,
  },
  {
    keys: ["partTime"],
    label: "part-time status not yet determined",
    missing: () => sql`d.offers_part_time IS NULL`,
  },
  {
    keys: ["fullTime"],
    label: "full-time status not yet determined",
    missing: () => sql`d.offers_full_time IS NULL`,
  },
  {
    keys: ["distance"],
    label: "distance-education status not yet determined",
    missing: () => sql`d.offers_distance_jd IS NULL`,
  },
  {
    keys: ["greReported"],
    label: "no reported GRE enrollment",
    missing: () => sql`d.gre_enrollees IS NULL`,
  },
  {
    keys: ["earlyDecision"],
    label: "no verified deadlines for the current cycle",
    missing: (
      cycle,
    ) => sql`NOT EXISTS (SELECT 1 FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
      WHERE ad.law_school_id = d.id AND c.label = ${cycle} AND ad.verification_status = 'verified')
      AND NOT EXISTS (SELECT 1 FROM school_coverage_states s JOIN admissions_cycles c ON c.id = s.cycle_id
      WHERE s.law_school_id = d.id AND c.label = ${cycle} AND s.dimension = 'applicationDeadline'
      AND s.state IN ('verified_rolling_no_fixed_deadline', 'verified_not_applicable', 'verified_not_published'))`,
  },
  {
    keys: ["deadlineFrom"],
    label: "no verified regular or final deadline for the current cycle",
    missing: (
      cycle,
    ) => sql`NOT EXISTS (SELECT 1 FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
      WHERE ad.law_school_id = d.id AND c.label = ${cycle} AND ad.kind IN ('regular','final')
      AND ad.verification_status = 'verified')`,
    detail: {
      label: [
        "admits on a rolling basis with no fixed deadline",
        "admit on a rolling basis with no fixed deadline",
      ],
      where: (
        cycle,
      ) => sql`EXISTS (SELECT 1 FROM school_coverage_states s JOIN admissions_cycles c ON c.id = s.cycle_id
        WHERE s.law_school_id = d.id AND c.label = ${cycle} AND s.dimension = 'applicationDeadline'
        AND s.state = 'verified_rolling_no_fixed_deadline')`,
    },
  },
  {
    keys: ["rolling"],
    label: "deadline policy not yet verified for the current cycle",
    missing: (
      cycle,
    ) => sql`NOT EXISTS (SELECT 1 FROM school_coverage_states s JOIN admissions_cycles c ON c.id = s.cycle_id
      WHERE s.law_school_id = d.id AND c.label = ${cycle} AND s.dimension = 'applicationDeadline'
      AND s.state IN ('verified_present', 'verified_rolling_no_fixed_deadline', 'verified_not_applicable', 'verified_not_published'))`,
  },
  {
    keys: ["acceptsTest"],
    label: "no verified policy on this test for the current cycle",
    // A verified LSAT policy says nothing about the GRE: only a verified row for the chosen
    // test, accepted or not, settles it.
    missing: (
      cycle,
      f,
    ) => sql`NOT EXISTS (SELECT 1 FROM test_policies t JOIN admissions_cycles c ON c.id = t.cycle_id
      WHERE t.law_school_id = d.id AND c.label = ${cycle} AND t.test = ${f.acceptsTest ?? "gre"}
      AND t.verification_status = 'verified')`,
  },
  {
    keys: ["lsatMin", "lsatMax"],
    label: "no reported median LSAT",
    missing: () => sql`d.lsat_50 IS NULL`,
  },
  {
    keys: ["gpaMin", "gpaMax"],
    label: "no reported median GPA",
    missing: () => sql`d.gpa_50 IS NULL`,
  },
  {
    keys: ["acceptanceMin", "acceptanceMax"],
    label: "no reported acceptance rate",
    missing: () => sql`d.acceptance_rate IS NULL`,
  },
  {
    keys: ["tuitionMin", "tuitionMax"],
    label: "no reported annual resident tuition",
    missing: () => sql`d.ft_resident_tuition IS NULL`,
    detail: {
      label: ["publishes only a per-credit rate", "publish only a per-credit rate"],
      where: () => sql`d.ft_resident_per_credit IS NOT NULL`,
    },
  },
  {
    keys: ["grantsPctMin"],
    label: "no reported share of students receiving grants",
    missing: () => sql`d.receiving_grants_pct IS NULL`,
  },
  {
    keys: ["feeMax"],
    label: "no reported application fee",
    missing: () => sql`d.aba_reported_fee IS NULL`,
  },
  {
    keys: ["classMin", "classMax"],
    label: "no reported first-year class size",
    missing: () => sql`d.first_year_enrollment IS NULL`,
  },
  {
    keys: ["jdMin", "jdMax"],
    label: "no reported total J.D. enrollment",
    missing: () => sql`en.total_jd IS NULL`,
  },
  {
    keys: ["facultyMin", "facultyMax"],
    label: "no reported full-time faculty count",
    missing: () => sql`fac.full_time_faculty IS NULL`,
  },
  {
    keys: ["transfersInMin", "transfersInMax"],
    label: "no reported transfers in",
    missing: () => sql`tr.transfers_in IS NULL`,
  },
  {
    keys: ["demoPctMin", "demoPctMax", "demoGroup"],
    label: (f) =>
      `no reported J.D. enrollment figure for the chosen group (${SHARE_GROUP_LABELS[f.demoGroup ?? "people_of_color"]})`,
    missing: () => sql`demo.share_pct IS NULL`,
  },
  {
    keys: ["barPassMin"],
    label: "no reported first-time bar passage",
    missing: () => sql`d.first_time_pass_pct IS NULL`,
  },
  {
    keys: ["employmentPctMin"],
    label: "no reported employment share",
    missing: () => sql`d.bar_req_ft_lt_pct IS NULL`,
  },
  {
    keys: ["area", "programKind", "pairing", "program"],
    label: "no verified programs on file yet",
    missing: () => noPrograms,
  },
];

export type UnknownExclusion = {
  /** The URL keys of the filter that excluded these schools. */
  keys: (keyof ExploreFilters)[];
  label: string;
  count: number;
  detail?: { label: readonly [string, string]; count: number };
};

/**
 * For each filter in force that needs a reported value, how many schools match every other
 * filter but have no value for this one. They are not shown, and the page says so: a school
 * with nothing reported has not failed the filter.
 */
async function directoryUnknownExclusionsUncached(f: ExploreFilters): Promise<UnknownExclusion[]> {
  const cycle = currentCycle().label;
  const active = UNKNOWN_SPECS.filter((spec) =>
    spec.keys.some((k) => f[k] !== undefined && f[k] !== false && f[k] !== ""),
  );
  const db = getDb();
  const out = await Promise.all(
    active.map(async (spec) => {
      const others: ExploreFilters = { ...f };
      for (const k of spec.keys) delete others[k];
      const where = sql.join([...whereClauses(others), spec.missing(cycle, f)], sql` AND `);
      const detail = spec.detail
        ? sql`count(*) FILTER (WHERE ${spec.detail.where(cycle)})::int`
        : sql`0`;
      const r = await db.execute<{ n: number; detail: number }>(
        sql`SELECT count(*)::int AS n, ${detail} AS detail FROM ${fromFor(f)} WHERE ${where}`,
      );
      const row = r.rows[0] ?? { n: 0, detail: 0 };
      return {
        keys: spec.keys,
        label: typeof spec.label === "function" ? spec.label(f) : spec.label,
        count: Number(row.n),
        ...(spec.detail && Number(row.detail) > 0
          ? { detail: { label: spec.detail.label, count: Number(row.detail) } }
          : {}),
      };
    }),
  );
  return out.filter((x) => x.count > 0);
}

/** How many schools matching the filters are in each state or territory (for the map view). */
async function directoryStateCountsUncached(f: ExploreFilters) {
  const where = sql.join(whereClauses(f), sql` AND `);
  const r = await getDb().execute<{ state: string; schools: number }>(sql`
    SELECT d.state, count(*)::int AS schools FROM ${fromFor(f)}
    WHERE ${where} AND d.state IS NOT NULL GROUP BY d.state ORDER BY d.state`);
  return r.rows;
}

/** How many active schools have a value in their latest verified 509 report, and its year(s). */
export type ReportCoverage = { schools: number; yearMin: number | null; yearMax: number | null };

/**
 * Coverage for one 509 dataset: each active school's latest verified report, counted when the
 * value is present. Table and column names are fixed strings, never user input.
 */
async function latestReportCoverage(
  table: "faculty_statistics" | "transfer_statistics" | "enrollment_demographics",
  column: "full_time_faculty" | "transfers_in" | "total",
  extra = sql``,
): Promise<ReportCoverage> {
  const r = await getDb().execute<{
    schools: number;
    year_min: number | null;
    year_max: number | null;
  }>(sql`
    SELECT count(*)::int AS schools, min(report_year)::int AS year_min, max(report_year)::int AS year_max
    FROM (SELECT DISTINCT ON (x.law_school_id) x.report_year, x.${sql.raw(column)} AS v
      FROM ${sql.raw(table)} x JOIN school_directory sd ON sd.id = x.law_school_id
      WHERE sd.directory_status = 'active' AND x.verification_status = 'verified' ${extra}
      ORDER BY x.law_school_id, x.report_year DESC) latest
    WHERE v IS NOT NULL`);
  const row = r.rows[0];
  return {
    schools: Number(row?.schools ?? 0),
    yearMin: row?.year_min ?? null,
    yearMax: row?.year_max ?? null,
  };
}

/** Which 509 report years the faculty, transfer and enrollment-share filters read. */
async function studentBodyCoverageUncached() {
  const [faculty, transfers, demographics] = await Promise.all([
    latestReportCoverage("faculty_statistics", "full_time_faculty"),
    latestReportCoverage("transfer_statistics", "transfers_in"),
    latestReportCoverage("enrollment_demographics", "total", sql`AND x."group" = 'total'`),
  ]);
  return { faculty, transfers, demographics };
}

/** Facet counts shown next to filters so users see how much verified data each covers. */
async function directoryFacetsUncached() {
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
    rolling: string;
    gre_accepted: string;
    jd_next_accepted: string;
    fee_reported: string;
  }>(sql`
    SELECT count(*)::text AS total,
      count(*) FILTER (WHERE offers_part_time)::text AS part_time,
      count(*) FILTER (WHERE offers_distance_jd)::text AS distance,
      count(*) FILTER (WHERE coalesce(gre_enrollees,0) > 0)::text AS gre,
      (SELECT count(DISTINCT ad.law_school_id) FROM application_deadlines ad JOIN admissions_cycles c ON c.id = ad.cycle_id
        WHERE c.label = ${cycle} AND ad.kind IN ('early_decision','early_decision_2') AND ad.verification_status = 'verified')::text AS ed_verified,
      count(*) FILTER (WHERE institution_type = 'public')::text AS public,
      count(*) FILTER (WHERE institution_type = 'private')::text AS private,
      count(*) FILTER (WHERE accreditation_status = 'aba_provisional')::text AS provisional,
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM school_coverage_states s JOIN admissions_cycles c ON c.id = s.cycle_id
        WHERE s.law_school_id = school_directory.id AND c.label = ${cycle} AND s.dimension = 'applicationDeadline'
        AND s.state = 'verified_rolling_no_fixed_deadline'))::text AS rolling,
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM test_policies t JOIN admissions_cycles c ON c.id = t.cycle_id
        WHERE t.law_school_id = school_directory.id AND c.label = ${cycle} AND t.test = 'gre' AND t.accepted
        AND t.verification_status = 'verified'))::text AS gre_accepted,
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM test_policies t JOIN admissions_cycles c ON c.id = t.cycle_id
        WHERE t.law_school_id = school_directory.id AND c.label = ${cycle} AND t.test = 'jd_next' AND t.accepted
        AND t.verification_status = 'verified'))::text AS jd_next_accepted,
      count(aba_reported_fee)::text AS fee_reported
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
  const studentBody = await studentBodyCoverage();
  return {
    total: Number(x.total),
    partTime: Number(x.part_time),
    distance: Number(x.distance),
    gre: Number(x.gre),
    edVerified: Number(x.ed_verified),
    public: Number(x.public),
    private: Number(x.private),
    provisional: Number(x.provisional),
    rolling: Number(x.rolling),
    greAccepted: Number(x.gre_accepted),
    jdNextAccepted: Number(x.jd_next_accepted),
    feeReported: Number(x.fee_reported),
    states: states.rows.map((s) => ({ state: s.state, count: Number(s.n) })),
    cycle,
    areaNames: areas.rows,
    kinds: kinds.rows,
    pairings: pairings.rows,
    studentBody,
  };
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const searchDirectory = publicCached("directory.searchDirectory", searchDirectoryUncached);
export const directoryUnknownExclusions = publicCached(
  "directory.directoryUnknownExclusions",
  directoryUnknownExclusionsUncached,
);
export const directoryStateCounts = publicCached(
  "directory.directoryStateCounts",
  directoryStateCountsUncached,
);
export const studentBodyCoverage = publicCached(
  "directory.studentBodyCoverage",
  studentBodyCoverageUncached,
);
export const directoryFacets = publicCached("directory.directoryFacets", directoryFacetsUncached);
