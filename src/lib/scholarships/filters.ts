import { SPONSOR_TYPES, type SponsorType } from "@/db/schema/scholarships";
import { STATES } from "@/lib/geo";
import { STAGE_FILTERS, type StageFilter } from "./labels";

/*
 * Scholarship directory filters from GET params. Every value is checked against a whitelist or
 * a pattern; anything unknown is dropped rather than echoed into a query. The query string is
 * the shareable state of the page.
 */

export const STATUS_FILTERS = ["open", "accepting", "upcoming", "closed", "discontinued"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  open: "Not closed (accepting, upcoming or check provider)",
  accepting: "Accepting applications",
  upcoming: "Upcoming",
  closed: "Closed for this cycle",
  discontinued: "Discontinued",
};

export const WITHIN_DAYS = [30, 60, 90, 180] as const;
export type WithinDays = (typeof WITHIN_DAYS)[number];

export const AMOUNT_STEPS = [500, 1000, 2500, 5000, 10000, 25000] as const;

export const SCHOLARSHIP_SORTS = ["deadline", "name", "amount"] as const;
export type ScholarshipSort = (typeof SCHOLARSHIP_SORTS)[number];
export const SCHOLARSHIP_SORT_LABELS: Record<ScholarshipSort, string> = {
  deadline: "Nearest deadline",
  name: "Name (A–Z)",
  amount: "Largest stated amount",
};

export type ScholarshipFilters = {
  q: string | null;
  stage: StageFilter | null;
  /** USPS code: national scholarships plus those limited to this state. */
  state: string | null;
  /** Only scholarships limited to the chosen state (needs `state`). */
  stateOnly: boolean;
  /** "national" = open nationally; "restricted" = limited to a place. */
  scope: "national" | "restricted" | null;
  area: string | null;
  sponsor: SponsorType | null;
  /** Stated amount range overlaps [minAmount, maxAmount] (USD). */
  minAmount: number | null;
  maxAmount: number | null;
  renewable: "yes" | "no" | null;
  /** Default (null) shows everything except discontinued scholarships. */
  status: StatusFilter | null;
  /** A fixed deadline within this many days from today. */
  within: WithinDays | null;
  /** A fixed deadline on or before this date (YYYY-MM-DD). */
  before: string | null;
  sort: ScholarshipSort;
  page: number;
};

type SP = Record<string, string | string[] | undefined>;

const one = (sp: SP, k: string): string | undefined => {
  const v = sp[k];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.trim() : undefined;
};

function pick<T extends string>(v: string | undefined, allowed: readonly T[]): T | null {
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

function amount(v: string | undefined): number | null {
  if (!v || !/^\d{1,7}$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n <= 1_000_000 ? n : null;
}

function validDate(v: string | undefined): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number) as [number, number, number];
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return v;
}

export function parseScholarshipFilters(sp: SP): ScholarshipFilters {
  const stateRaw = one(sp, "state")?.toUpperCase();
  const state = stateRaw && stateRaw in STATES ? stateRaw : null;
  const area = one(sp, "area");
  const within = Number(one(sp, "within"));
  const page = Number(one(sp, "page") ?? "1");
  let minAmount = amount(one(sp, "min"));
  let maxAmount = amount(one(sp, "max"));
  if (minAmount !== null && maxAmount !== null && minAmount > maxAmount)
    [minAmount, maxAmount] = [maxAmount, minAmount];
  return {
    q: one(sp, "q")?.slice(0, 100) || null,
    stage: pick(one(sp, "stage"), STAGE_FILTERS),
    state,
    stateOnly: !!state && one(sp, "stateOnly") === "1",
    scope: pick(one(sp, "scope"), ["national", "restricted"] as const),
    area: area && /^[a-z0-9-]{1,80}$/.test(area) ? area : null,
    sponsor: pick(one(sp, "sponsor"), SPONSOR_TYPES),
    minAmount,
    maxAmount,
    renewable: pick(one(sp, "renewable"), ["yes", "no"] as const),
    status: pick(one(sp, "status"), STATUS_FILTERS),
    within: (WITHIN_DAYS as readonly number[]).includes(within) ? (within as WithinDays) : null,
    before: validDate(one(sp, "before")),
    sort: pick(one(sp, "sort"), SCHOLARSHIP_SORTS) ?? "deadline",
    page: Number.isInteger(page) && page > 0 && page < 1000 ? page : 1,
  };
}

/** How many filters are applied (sort and page are not filters). */
export function activeScholarshipFilterCount(f: ScholarshipFilters): number {
  return (
    [
      f.q,
      f.stage,
      f.state,
      f.scope,
      f.area,
      f.sponsor,
      f.minAmount,
      f.maxAmount,
      f.renewable,
      f.status,
      f.within,
      f.before,
    ].filter((v) => v !== null).length + (f.stateOnly ? 1 : 0)
  );
}

/** Rebuild the query string (shareable URL, pagination and sort links). */
export function scholarshipFiltersToQuery(
  f: ScholarshipFilters,
  overrides: Partial<{ page: number; sort: ScholarshipSort }> = {},
): string {
  const p = new URLSearchParams();
  const set = (k: string, v: string | number | boolean | null) => {
    if (v === null || v === false || v === "") return;
    p.set(k, v === true ? "1" : String(v));
  };
  set("q", f.q);
  set("stage", f.stage);
  set("state", f.state);
  set("stateOnly", f.state ? f.stateOnly : false);
  set("scope", f.scope);
  set("area", f.area);
  set("sponsor", f.sponsor);
  set("min", f.minAmount);
  set("max", f.maxAmount);
  set("renewable", f.renewable);
  set("status", f.status);
  set("within", f.within);
  set("before", f.before);
  const sort = overrides.sort ?? f.sort;
  if (sort !== "deadline") set("sort", sort);
  const page = overrides.page ?? f.page;
  if (page > 1) set("page", page);
  return p.toString();
}

/** Stage filter → the audience stages it matches. */
export function stagesFor(stage: StageFilter): string[] {
  return stage === "law_student" ? ["1l", "2l", "3l"] : [stage];
}
