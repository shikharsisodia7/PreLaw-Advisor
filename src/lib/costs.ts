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
