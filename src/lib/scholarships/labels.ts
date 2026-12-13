import type {
  AudienceStage,
  GeographyScope,
  ScholarshipRecurrence as Recurrence,
  SavedScholarshipStatus,
  ScholarshipCheckResult,
  SponsorType,
} from "@/db/schema/scholarships";
import { STATES } from "@/lib/geo";

export const SPONSOR_TYPE_LABELS: Record<SponsorType, string> = {
  national_bar: "National bar association",
  state_bar: "State bar association",
  local_bar: "City or county bar association",
  bar_foundation: "Bar foundation",
  affinity_bar: "Affinity bar association",
  professional_org: "Professional legal organization",
  public_interest: "Public-interest or civil-rights organization",
  government: "Government program",
  foundation: "Foundation or nonprofit",
  other: "Other organization",
};

export const STAGE_LABELS: Record<AudienceStage, string> = {
  prelaw: "Prelaw (applying to law school)",
  incoming_1l: "Incoming 1L (admitted)",
  "1l": "1L (first-year law student)",
  "2l": "2L",
  "3l": "3L or 4L",
  bar_applicant: "Graduate preparing for the bar",
};

/** Shorter stage labels for tables. */
export const STAGE_SHORT: Record<AudienceStage, string> = {
  prelaw: "Prelaw",
  incoming_1l: "Incoming 1L",
  "1l": "1L",
  "2l": "2L",
  "3l": "3L/4L",
  bar_applicant: "Bar applicant",
};

export const STAGE_FILTERS = [
  "prelaw",
  "incoming_1l",
  "law_student",
  "1l",
  "2l",
  "3l",
  "bar_applicant",
] as const;
export type StageFilter = (typeof STAGE_FILTERS)[number];
export const STAGE_FILTER_LABELS: Record<StageFilter, string> = {
  ...STAGE_LABELS,
  law_student: "Any current law student (1L–3L)",
};

export const GEOGRAPHY_SCOPE_LABELS: Record<GeographyScope, string> = {
  national: "National",
  state: "State",
  regional: "Regional",
  local: "Local",
};

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  annual: "Every year",
  one_time: "One time",
  irregular: "Not on a fixed schedule",
};

export const SAVED_SCHOLARSHIP_STATUS_LABELS: Record<SavedScholarshipStatus, string> = {
  interested: "Interested",
  preparing: "Preparing",
  submitted: "Submitted",
  awarded: "Awarded",
  not_awarded: "Not awarded",
};

/** Where a scholarship is open: "National", or the states with the provider's own note. */
export function geographyLabel(s: {
  geographyScope: GeographyScope;
  geographyStates: string[];
  geographyNote?: string | null;
}): string {
  if (s.geographyScope === "national" && !s.geographyStates.length) return "National";
  const names = s.geographyStates.map((c) => STATES[c]?.name ?? c);
  const base = names.length
    ? `${GEOGRAPHY_SCOPE_LABELS[s.geographyScope]}: ${names.join(", ")}`
    : GEOGRAPHY_SCOPE_LABELS[s.geographyScope];
  return base;
}

export function stagesLabel(stages: readonly string[]): string {
  if (!stages.length) return "Not reported";
  return stages.map((s) => STAGE_SHORT[s as AudienceStage] ?? s).join(", ");
}

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

/** The amount in dollars when stated, otherwise the provider's wording, otherwise "Not reported". */
export function amountLabel(s: {
  amountMinUsd: number | null;
  amountMaxUsd: number | null;
  amountText: string | null;
}): string {
  const { amountMinUsd: lo, amountMaxUsd: hi } = s;
  if (lo !== null && hi !== null) return lo === hi ? usd(hi) : `${usd(lo)}–${usd(hi)}`;
  if (hi !== null) return `Up to ${usd(hi)}`;
  if (lo !== null) return `From ${usd(lo)}`;
  return s.amountText?.trim() || "Not reported";
}

export function renewableLabel(v: boolean | null): string {
  if (v === null) return "Not reported";
  return v ? "Renewable" : "Not renewable";
}

export { usd as formatUsd };

export const CHECK_RESULT_LABELS: Record<ScholarshipCheckResult, string> = {
  confirmed: "Confirmed",
  changed: "Page changed",
  not_found: "Page not found",
  blocked: "Blocked",
  fetch_failed: "Fetch failed",
  expired: "Deadline passed",
  withdrawn: "Withdrawn",
  discontinued: "Discontinued",
  restored: "Listed",
};

export const CHECK_METHOD_LABELS: Record<"automated_fetch" | "expiry_job" | "manual", string> = {
  automated_fetch: "Automatic fetch",
  expiry_job: "Expiry job",
  manual: "Reviewer",
};
