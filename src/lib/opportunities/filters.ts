import type {
  Commitment,
  Compensation,
  EmployerType,
  OpportunityCategory,
  WorkMode,
} from "@/db/schema/opportunities";
import { STATES } from "@/lib/geo";
import { LISTING_STATUSES, type ListingStatus } from "./availability";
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
 * unknown is dropped rather than echoed into a query. Filters round-trip through
 * `filtersToQuery`, so every filtered view has a shareable URL.
 */

/**
 * Pay filter values. "not_stated" is its own choice and is never folded into "unpaid": a page
 * that says nothing about pay is not a page that says the role is unpaid.
 */
export const PAY_FILTERS = ["paid", "stipend", "unpaid", "credit", "varies", "not_stated"] as const;
export type PayFilter = (typeof PAY_FILTERS)[number];
export const PAY_FILTER_LABELS: Record<PayFilter, string> = {
  paid: "Paid (wage or salary)",
  stipend: "Stipend",
  unpaid: "Unpaid",
  credit: "Academic credit only",
  varies: "Varies",
  not_stated: "Pay not stated",
};
/** The stored compensation values each pay filter matches. */
export const PAY_FILTER_COMPENSATION: Record<PayFilter, Compensation[]> = {
  paid: ["paid"],
  stipend: ["stipend"],
  unpaid: ["unpaid"],
  credit: ["academic_credit"],
  varies: ["varies"],
  not_stated: ["not_published"],
};

/** Broad kinds of experience, each a set of categories (for a short, mobile-friendly filter). */
export const EXPERIENCE_TYPES = [
  "internship",
  "volunteer",
  "fellowship",
  "pipeline",
  "research",
  "job",
] as const;
export type ExperienceType = (typeof EXPERIENCE_TYPES)[number];
export const EXPERIENCE_TYPE_LABELS: Record<ExperienceType, string> = {
  internship: "Internships and externships",
  volunteer: "Volunteer programs",
  fellowship: "Fellowships",
  pipeline: "Pre-law pipeline and summer programs",
  research: "Research and policy",
  job: "Jobs (paralegal, legal assistant)",
};
export const EXPERIENCE_TYPE_CATEGORIES: Record<ExperienceType, OpportunityCategory[]> = {
  internship: [
    "law_firm_internship",
    "undergraduate_legal_internship",
    "judicial_internship",
    "court_internship",
    "prosecutor_internship",
    "public_defender_internship",
    "government_internship",
    "congressional_internship",
    "legislative_internship",
    "human_rights",
    "civil_rights",
    "public_interest",
    "compliance_internship",
    "regulatory_affairs",
    "legal_technology",
  ],
  volunteer: ["legal_aid_volunteer", "court_volunteer"],
  fellowship: ["summer_fellowship"],
  pipeline: [
    "prelaw_pipeline",
    "law_school_summer_program",
    "mentorship",
    "attorney_shadowing",
    "mock_trial",
    "debate",
    "prelaw_society",
  ],
  research: ["policy_research", "undergraduate_research"],
  job: ["paralegal", "legal_assistant"],
};

/** Deadline windows: a fixed deadline within N days of today, or rolling admission. */
export const DUE_WINDOWS = ["30", "60", "90", "rolling"] as const;
export type DueWindow = (typeof DUE_WINDOWS)[number];
export const DUE_WINDOW_LABELS: Record<DueWindow, string> = {
  "30": "Deadline in the next 30 days",
  "60": "Deadline in the next 60 days",
  "90": "Deadline in the next 90 days",
  rolling: "Rolling applications",
};

export type OpportunityFilters = {
  q: string | null;
  state: string | null;
  city: string | null;
  mode: Exclude<WorkMode, "unknown"> | null;
  /** With a state: also include remote listings (state OR remote). */
  remote: boolean;
  /** Any of these pay values (empty = any). */
  pay: PayFilter[];
  type: ExperienceType | null;
  category: OpportunityCategory | null;
  area: string | null;
  employer: EmployerType | null;
  undergrad: boolean;
  year: ClassYear | null;
  majorReq: "has" | "none" | null;
  expReq: "has" | "none" | null;
  before: string | null;
  due: DueWindow | null;
  /** One listing status (see `listingStatus`); null = every status except closed. */
  status: ListingStatus | null;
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

/** Every value of a repeated parameter (`pay=paid&pay=stipend`) or a comma list. */
const many = (sp: SP, k: string): string[] => {
  const v = sp[k];
  let list: string[] = [];
  if (Array.isArray(v)) list = v;
  else if (typeof v === "string") list = [v];
  return list
    .flatMap((x) => x.split(","))
    .map((x) => x.trim())
    .filter(Boolean);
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
  // `accepting=1` is the older spelling of `status=accepting`; shared links keep working.
  const status =
    pick(one(sp, "status"), LISTING_STATUSES) ??
    (one(sp, "accepting") === "1" ? "accepting" : null);
  return {
    q,
    state: stateRaw && stateRaw in STATES ? stateRaw : null,
    city,
    mode: pick(
      one(sp, "mode"),
      WORK_MODES.filter((m) => m !== "unknown"),
    ),
    remote: one(sp, "remote") === "1",
    pay: [...new Set(many(sp, "pay"))].filter((p): p is PayFilter =>
      (PAY_FILTERS as readonly string[]).includes(p),
    ),
    type: pick(one(sp, "type"), EXPERIENCE_TYPES),
    category: pick(one(sp, "category"), OPPORTUNITY_CATEGORIES),
    area: area && /^[a-z0-9-]{1,80}$/.test(area) ? area : null,
    employer: pick(one(sp, "employer"), EMPLOYER_TYPES),
    undergrad: one(sp, "undergrad") === "1",
    year: pick(one(sp, "year"), CLASS_YEARS),
    majorReq: pick(one(sp, "majorReq"), ["has", "none"] as const),
    expReq: pick(one(sp, "expReq"), ["has", "none"] as const),
    before: before && /^\d{4}-\d{2}-\d{2}$/.test(before) ? before : null,
    due: pick(one(sp, "due"), DUE_WINDOWS),
    status,
    // Asking for closed listings by status includes them.
    includeClosed: one(sp, "closed") === "1" || status === "closed",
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
      f.type,
      f.category,
      f.area,
      f.employer,
      f.year,
      f.majorReq,
      f.expReq,
      f.before,
      f.due,
      f.status,
      f.term,
      f.commitment,
    ].filter(Boolean).length +
    (f.pay.length ? 1 : 0) +
    (f.remote ? 1 : 0) +
    (f.undergrad ? 1 : 0) +
    (f.includeClosed && f.status !== "closed" ? 1 : 0)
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
  set("remote", f.remote);
  for (const v of f.pay) p.append("pay", v);
  set("type", f.type);
  set("category", f.category);
  set("area", f.area);
  set("employer", f.employer);
  set("undergrad", f.undergrad);
  set("year", f.year);
  set("majorReq", f.majorReq);
  set("expReq", f.expReq);
  set("before", f.before);
  set("due", f.due);
  set("status", f.status);
  if (f.status !== "closed") set("closed", f.includeClosed);
  set("term", f.term);
  set("commitment", f.commitment);
  const sort = overrides.sort ?? f.sort;
  if (sort && sort !== "deadline") set("sort", sort);
  const page = overrides.page ?? f.page;
  if (page > 1) set("page", page);
  return p.toString();
}
