import type {
  Commitment,
  EmployerType,
  OpportunityCategory,
  WorkMode,
} from "@/db/schema/opportunities";
import { STATES } from "@/lib/geo";
import {
  CLASS_YEARS,
  COMMITMENTS,
  EMPLOYER_TYPES,
  OPPORTUNITY_CATEGORIES,
  TERMS,
  WORK_MODES,
  type ClassYear,
  type Term,
} from "./labels";

/*
 * Directory filters from GET params. Every value is checked against a whitelist; anything
 * unknown is dropped rather than echoed into a query.
 */

export type OpportunityFilters = {
  q: string | null;
  state: string | null;
  city: string | null;
  mode: Exclude<WorkMode, "unknown"> | null;
  pay: "paid" | "unpaid" | null;
  category: OpportunityCategory | null;
  area: string | null;
  employer: EmployerType | null;
  undergrad: boolean;
  year: ClassYear | null;
  majorReq: "has" | "none" | null;
  expReq: "has" | "none" | null;
  before: string | null;
  accepting: boolean;
  /** Closed and expired listings are hidden unless this is set (`closed=1`). */
  includeClosed: boolean;
  term: Term | null;
  commitment: Exclude<Commitment, "unknown" | "varies"> | null;
  /** Result order. Open listings always come first; this orders within open and closed. */
  sort?: OpportunitySort;
  page: number;
};

export const OPPORTUNITY_SORTS = ["deadline", "verified", "organization"] as const;
export type OpportunitySort = (typeof OPPORTUNITY_SORTS)[number];
export const OPPORTUNITY_SORT_LABELS: Record<OpportunitySort, string> = {
  deadline: "Nearest deadline",
  verified: "Most recently verified",
  organization: "Organization (A–Z)",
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

export function parseOpportunityFilters(sp: SP): OpportunityFilters {
  const q = one(sp, "q")?.slice(0, 100) || null;
  const stateRaw = one(sp, "state")?.toUpperCase();
  const city = one(sp, "city")?.slice(0, 80) || null;
  const area = one(sp, "area");
  const before = one(sp, "before");
  const page = Number(one(sp, "page") ?? "1");
  return {
    q,
    state: stateRaw && stateRaw in STATES ? stateRaw : null,
    city,
    mode: pick(
      one(sp, "mode"),
      WORK_MODES.filter((m) => m !== "unknown"),
    ),
    pay: pick(one(sp, "pay"), ["paid", "unpaid"] as const),
    category: pick(one(sp, "category"), OPPORTUNITY_CATEGORIES),
    area: area && /^[a-z0-9-]{1,80}$/.test(area) ? area : null,
    employer: pick(one(sp, "employer"), EMPLOYER_TYPES),
    undergrad: one(sp, "undergrad") === "1",
    year: pick(one(sp, "year"), CLASS_YEARS),
    majorReq: pick(one(sp, "majorReq"), ["has", "none"] as const),
    expReq: pick(one(sp, "expReq"), ["has", "none"] as const),
    before: before && /^\d{4}-\d{2}-\d{2}$/.test(before) ? before : null,
    accepting: one(sp, "accepting") === "1",
    includeClosed: one(sp, "closed") === "1",
    term: pick(one(sp, "term"), TERMS),
    commitment: pick(
      one(sp, "commitment"),
      COMMITMENTS.filter((c) => c === "full_time" || c === "part_time"),
    ),
    sort: pick(one(sp, "sort"), OPPORTUNITY_SORTS) ?? "deadline",
    page: Number.isInteger(page) && page > 0 && page < 1000 ? page : 1,
  };
}

/** How many filters are applied (for "Clear filters" and the result summary). */
export function activeFilterCount(f: OpportunityFilters): number {
  return (
    [
      f.q,
      f.state,
      f.city,
      f.mode,
      f.pay,
      f.category,
      f.area,
      f.employer,
      f.year,
      f.majorReq,
      f.expReq,
      f.before,
      f.term,
      f.commitment,
    ].filter(Boolean).length +
    (f.undergrad ? 1 : 0) +
    (f.accepting ? 1 : 0) +
    (f.includeClosed ? 1 : 0)
  );
}

/** Rebuild a query string from filters (used for pagination links). */
export function filtersToQuery(
  f: OpportunityFilters,
  overrides: Partial<{ page: number; sort: OpportunitySort }> = {},
) {
  const p = new URLSearchParams();
  const set = (k: string, v: string | null | boolean | number) => {
    if (v === null || v === false || v === "") return;
    p.set(k, v === true ? "1" : String(v));
  };
  set("q", f.q);
  set("state", f.state);
  set("city", f.city);
  set("mode", f.mode);
  set("pay", f.pay);
  set("category", f.category);
  set("area", f.area);
  set("employer", f.employer);
  set("undergrad", f.undergrad);
  set("year", f.year);
  set("majorReq", f.majorReq);
  set("expReq", f.expReq);
  set("before", f.before);
  set("accepting", f.accepting);
  set("closed", f.includeClosed);
  set("term", f.term);
  set("commitment", f.commitment);
  const sort = overrides.sort ?? f.sort;
  if (sort && sort !== "deadline") set("sort", sort);
  const page = overrides.page ?? f.page;
  if (page > 1) set("page", page);
  return p.toString();
}
