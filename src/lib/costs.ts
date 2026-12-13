/**
 * Transparent cost arithmetic. Every total is a PreLaw Advisor CALCULATION built from
 * explicitly listed inputs; school-published figures are passed in and labelled as such.
 * No scholarship is assumed unless the user entered an actual offer.
 */

export type CostLine = {
  label: string;
  amount: number;
  /** "school" = published by the school / ABA report; "user" = entered by the user. */
  origin: "school" | "user";
  sourceLabel?: string;
};

export type CostEstimateInput = {
  tuition: number | null;
  fees: number | null;
  livingExpenses: number | null;
  livingLabel?: string;
  otherCosts?: { label: string; amount: number }[];
  annualScholarship?: number | null;
  years?: number;
};

export type CostEstimate = {
  lines: CostLine[];
  annualGross: number;
  annualScholarship: number;
  annualNet: number;
  years: number;
  totalGross: number;
  totalNet: number;
  missing: string[];
  /** True when every component needed for a full cost of attendance was available. */
  complete: boolean;
};

function roundDollars(n: number): number {
  return Math.round(n);
}

export function estimateCost(input: CostEstimateInput): CostEstimate {
  const years = input.years ?? 3;
  if (!Number.isInteger(years) || years < 1 || years > 6)
    throw new RangeError("years must be an integer from 1 to 6");
  const lines: CostLine[] = [];
  const missing: string[] = [];
  const add = (
    label: string,
    amount: number | null | undefined,
    origin: CostLine["origin"],
    sourceLabel?: string,
  ) => {
    if (amount === null || amount === undefined) {
      missing.push(label);
      return;
    }
    if (!Number.isFinite(amount) || amount < 0)
      throw new RangeError(`${label} must be a non-negative amount`);
    lines.push({ label, amount: roundDollars(amount), origin, sourceLabel });
  };
  add("Tuition", input.tuition, "school", "School-reported (ABA Standard 509)");
  add("Mandatory fees", input.fees, "school", "School-reported (ABA Standard 509)");
  add(
    input.livingLabel ?? "Living expenses",
    input.livingExpenses,
    "school",
    "School estimate (ABA Standard 509)",
  );
  for (const o of input.otherCosts ?? []) add(o.label, o.amount, "user");

  const annualGross = lines.reduce((s, l) => s + l.amount, 0);
  const scholarship = input.annualScholarship ?? 0;
  if (!Number.isFinite(scholarship) || scholarship < 0)
    throw new RangeError("Scholarship must be a non-negative amount");
  const annualScholarship = roundDollars(scholarship);
  const annualNet = Math.max(0, annualGross - annualScholarship);
  return {
    lines,
    annualGross,
    annualScholarship,
    annualNet,
    years,
    totalGross: annualGross * years,
    totalNet: annualNet * years,
    missing,
    complete: missing.length === 0,
  };
}

export type TuitionRates = {
  resident: number | null;
  residentFees: number | null;
  nonresident: number | null;
  nonresidentFees: number | null;
  /** From `law_schools.institution_type`; null when the school's type is not on file. */
  institutionType: "public" | "private" | null;
};

export type TuitionPick = {
  tuition: number | null;
  fees: number | null;
  /**
   * Which published row the figures came from. "single_rate" = a private school that reported
   * one full-time annual rate (the resident column), which applies whatever your residency.
   */
  basis: "resident" | "nonresident" | "single_rate" | "not_reported";
};

/**
 * The full-time annual tuition and fees that apply to a residency. A missing out-of-state figure
 * is never filled from the in-state one at a public school (where they differ, and a school may
 * bill nonresidents by the credit instead); only a private school's single published rate is
 * used for both, and it is labelled as such.
 */
export function tuitionFor(r: TuitionRates, residency: "resident" | "nonresident"): TuitionPick {
  if (residency === "resident") {
    return r.resident === null && r.residentFees === null
      ? { tuition: null, fees: null, basis: "not_reported" }
      : { tuition: r.resident, fees: r.residentFees, basis: "resident" };
  }
  if (r.nonresident !== null)
    return { tuition: r.nonresident, fees: r.nonresidentFees, basis: "nonresident" };
  if (r.institutionType === "private" && r.resident !== null)
    return { tuition: r.resident, fees: r.residentFees, basis: "single_rate" };
  return { tuition: null, fees: null, basis: "not_reported" };
}

/** Net tuition only (tuition + fees − scholarship), floored at zero. */
export function netTuition(
  tuition: number,
  fees: number | null,
  annualScholarship: number,
): number {
  return Math.max(0, roundDollars(tuition + (fees ?? 0) - annualScholarship));
}

export function formatUsd(n: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    notation: opts.compact ? "compact" : "standard",
  }).format(n);
}

export type PerCreditRates = {
  resident: number | null;
  residentFees: number | null;
  nonresident: number | null;
  nonresidentFees: number | null;
  institutionType: "public" | "private" | null;
};

export type PerCreditPick = {
  /** The published full-time per-credit rate that applies, or null when none was published. */
  rate: number | null;
  /** The published annual fees reported beside that per-credit rate. */
  fees: number | null;
  basis: TuitionPick["basis"];
};

/**
 * The published full-time per-credit rate for a residency, with the same rule as `tuitionFor`:
 * a missing out-of-state rate is never filled from the in-state one, except a private school's
 * single published rate, which is labelled as such.
 */
export function perCreditFor(
  r: PerCreditRates,
  residency: "resident" | "nonresident",
): PerCreditPick {
  if (residency === "resident")
    return r.resident === null
      ? { rate: null, fees: null, basis: "not_reported" }
      : { rate: r.resident, fees: r.residentFees, basis: "resident" };
  if (r.nonresident !== null)
    return { rate: r.nonresident, fees: r.nonresidentFees, basis: "nonresident" };
  if (r.institutionType === "private" && r.resident !== null)
    return { rate: r.resident, fees: r.residentFees, basis: "single_rate" };
  return { rate: null, fees: null, basis: "not_reported" };
}

/** Most credits a student can enter per year. */
export const MAX_CREDITS_PER_YEAR = 60;

/** The student's expected credits per year from the address: a whole number 1–60, or null. */
export function parseCreditsPerYear(v: string | null | undefined): number | null {
  if (!v || !/^\d{1,2}$/.test(v.trim())) return null;
  const n = Number(v.trim());
  return n >= 1 && n <= MAX_CREDITS_PER_YEAR ? n : null;
}

/**
 * Annual tuition calculated from a published per-credit rate and the credits the student expects
 * to take. This is the student's assumption times the published rate, not a published figure.
 */
export function tuitionFromCredits(rate: number, creditsPerYear: number): number {
  if (!Number.isFinite(rate) || rate < 0) throw new RangeError("rate must be non-negative");
  if (!Number.isInteger(creditsPerYear) || creditsPerYear < 1)
    throw new RangeError("credits must be a whole number of at least 1");
  return roundDollars(rate * creditsPerYear);
}
