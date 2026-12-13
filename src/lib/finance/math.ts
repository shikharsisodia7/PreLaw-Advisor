/**
 * Pure arithmetic for the financial planner. Every number is a PreLaw Advisor CALCULATION from
 * the student's own inputs; nothing here is a quote, an aid offer or advice. The assumptions the
 * calculation makes are returned with every result so the page can print them.
 */
import { PROFESSIONAL_LIMITS, tieredStandardMaxYears } from "./federal";

export const COST_KEYS = [
  "tuition",
  "fees",
  "housing",
  "foodPersonal",
  "transportation",
  "books",
  "healthInsurance",
  "other",
] as const;
export type CostKey = (typeof COST_KEYS)[number];

export const COST_LABELS: Record<CostKey, string> = {
  tuition: "Tuition",
  fees: "Fees",
  housing: "Housing",
  foodPersonal: "Food & personal",
  transportation: "Transportation",
  books: "Books & supplies",
  healthInsurance: "Health insurance",
  other: "Other",
};

export type ScenarioInput = {
  years: number;
  /** Annual amounts for the first year, in dollars. */
  costs: Record<CostKey, number>;
  /** Applied to every cost component each year after the first, compounding. */
  annualIncreasePct: number;
  scholarshipAnnual: number;
  grantsAnnual: number;
  familySupportAnnual: number;
  workIncomeAnnual: number;
  /** One pool of savings, applied in year 1 first and carried forward until used. */
  savingsTotal: number;
  /** Null = not entered; repayment figures are then not calculated. */
  loanInterestRatePct: number | null;
  loanOriginationFeePct: number | null;
  repaymentYears: number;
};

export type YearRow = {
  year: number;
  gross: number;
  scholarship: number;
  grants: number;
  familySupport: number;
  workIncome: number;
  savingsUsed: number;
  /** Cost left after every resource; never negative. */
  borrowingNeed: number;
  /** Loan principal needed so the disbursed amount covers the need after the origination fee. */
  grossPrincipal: number;
  /** Interest accrued on this year's principal from disbursement until repayment begins. */
  interestAccrued: number;
};

export type ScenarioResult = {
  years: YearRow[];
  totalGross: number;
  totalAid: number;
  totalScholarshipAndGrants: number;
  totalSupport: number;
  savingsUsed: number;
  savingsLeft: number;
  /** Total gross cost minus scholarships and grants (before support, work and savings). */
  netCost: number;
  totalBorrowingNeed: number;
  totalPrincipal: number;
  totalFees: number;
  interestDuringSchool: number;
  /** Balance assumed to enter repayment: principal plus interest accrued during school. */
  balanceAtRepayment: number;
  monthlyPayment: number | null;
  totalRepaid: number | null;
  totalInterest: number | null;
  repaymentYears: number;
  /** Tiered Standard Plan maximum term for the estimated principal (information only). */
  tieredStandardMaxYears: number | null;
  flags: CapFlags;
  rateEntered: boolean;
};

export type CapFlags = {
  annualOverLimit: boolean;
  aggregateOverLimit: boolean;
  lifetimeOverLimit: boolean;
  maxAnnualPrincipal: number;
  yearsOverAnnual: number[];
};

export const ASSUMPTIONS: { key: string; text: string }[] = [
  {
    key: "estimates",
    text: "Every figure is an estimate calculated from the amounts you entered. None of it is a guaranteed cost, a guaranteed award or a loan offer.",
  },
  {
    key: "increase",
    text: "The annual increase applies to every cost line each year after the first, compounding (year 2 = year 1 × (1 + increase), and so on).",
  },
  {
    key: "aid-flat",
    text: "Scholarship, grants, family support and work income stay at the amount you entered every year. A scholarship is assumed to renew every year; conditional scholarships can be reduced or lost.",
  },
  {
    key: "savings",
    text: "Savings are one pool, used in year 1 first and carried into later years until they run out.",
  },
  {
    key: "no-negative",
    text: "Money left over in a year (other than savings) does not carry forward, and borrowing is never negative.",
  },
  {
    key: "fee",
    text: "The origination fee is deducted from each disbursement, so the loan principal is grossed up: principal = amount needed ÷ (1 − fee).",
  },
  {
    key: "in-school-interest",
    text: "Unsubsidized interest accrues from disbursement. Each year's loan is treated as disbursed at the start of that year, with simple interest until the end of the final year; that interest is added to the balance when repayment starts. Grace periods, deferment, capitalization rules and RAP benefits are not modeled.",
  },
  {
    key: "repayment",
    text: "Repayment is a standard fixed monthly payment (amortization) over the number of years you chose, at the rate you entered. It is not the Repayment Assistance Plan (RAP), whose payment depends on income.",
  },
  {
    key: "caps",
    text: "Loan limits are checked against principal (including the fee): $50,000 a year and $200,000 aggregate for professional students without the interim exception, $257,500 lifetime (studentaid.gov). Earlier graduate borrowing counts against the aggregate and is not included here.",
  },
];

const nonneg = (n: number, label: string) => {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`${label} must be a non-negative number`);
  return n;
};

/** Cost of one component in a given year (1-based) with compounding annual increase. */
export function costInYear(base: number, increasePct: number, year: number): number {
  nonneg(base, "Cost");
  nonneg(increasePct, "Annual increase");
  if (!Number.isInteger(year) || year < 1) throw new RangeError("year must be a positive integer");
  return base * Math.pow(1 + increasePct / 100, year - 1);
}

/** Principal to borrow so that `net` is disbursed after a fee of `feePct` percent. */
export function grossUpForFee(net: number, feePct: number | null): number {
  nonneg(net, "Amount");
  const f = (feePct ?? 0) / 100;
  if (f < 0 || f >= 1) throw new RangeError("Origination fee must be from 0 to under 100%");
  return net / (1 - f);
}

/** Standard fixed monthly payment for `principal` at `annualRatePct` over `years`. */
export function monthlyPayment(principal: number, annualRatePct: number, years: number): number {
  nonneg(principal, "Principal");
  nonneg(annualRatePct, "Interest rate");
  if (!Number.isInteger(years) || years < 1)
    throw new RangeError("years must be a positive integer");
  const n = years * 12;
  if (principal === 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function amortization(principal: number, annualRatePct: number, years: number) {
  const payment = monthlyPayment(principal, annualRatePct, years);
  const totalRepaid = payment * years * 12;
  return { payment, totalRepaid, totalInterest: totalRepaid - principal };
}

/** Simple interest on `principal` for `years` years. */
export function simpleInterest(principal: number, annualRatePct: number, years: number): number {
  return (
    nonneg(principal, "Principal") * (nonneg(annualRatePct, "Rate") / 100) * nonneg(years, "Years")
  );
}

export function evaluateScenario(input: ScenarioInput): ScenarioResult {
  const n = input.years;
  if (!Number.isInteger(n) || n < 1 || n > 6) throw new RangeError("years must be 1 to 6");
  const rate = input.loanInterestRatePct;
  const rateEntered = rate !== null && rate !== undefined;
  let savingsLeft = nonneg(input.savingsTotal, "Savings");
  const rows: YearRow[] = [];
  for (let y = 1; y <= n; y++) {
    const gross = COST_KEYS.reduce(
      (s, k) => s + costInYear(input.costs[k] ?? 0, input.annualIncreasePct, y),
      0,
    );
    const scholarship = nonneg(input.scholarshipAnnual, "Scholarship");
    const grants = nonneg(input.grantsAnnual, "Grants");
    const familySupport = nonneg(input.familySupportAnnual, "Family support");
    const workIncome = nonneg(input.workIncomeAnnual, "Work income");
    const afterAid = Math.max(0, gross - scholarship - grants - familySupport - workIncome);
    const savingsUsed = Math.min(savingsLeft, afterAid);
    savingsLeft -= savingsUsed;
    const borrowingNeed = Math.max(0, afterAid - savingsUsed);
    const grossPrincipal = grossUpForFee(borrowingNeed, input.loanOriginationFeePct);
    // Disbursed at the start of year y, interest runs to the end of year n.
    const interestAccrued = rateEntered ? simpleInterest(grossPrincipal, rate!, n - y + 1) : 0;
    rows.push({
      year: y,
      gross,
      scholarship,
      grants,
      familySupport,
      workIncome,
      savingsUsed,
      borrowingNeed,
      grossPrincipal,
      interestAccrued,
    });
  }
  const sum = (f: (r: YearRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const totalGross = sum((r) => r.gross);
  const totalScholarshipAndGrants = sum((r) => r.scholarship + r.grants);
  const totalSupport = sum((r) => r.familySupport + r.workIncome);
  const totalPrincipal = sum((r) => r.grossPrincipal);
  const totalBorrowingNeed = sum((r) => r.borrowingNeed);
  const interestDuringSchool = sum((r) => r.interestAccrued);
  const balanceAtRepayment = totalPrincipal + interestDuringSchool;
  const am = rateEntered ? amortization(balanceAtRepayment, rate!, input.repaymentYears) : null;
  return {
    years: rows,
    totalGross,
    totalAid: totalScholarshipAndGrants,
    totalScholarshipAndGrants,
    totalSupport,
    savingsUsed: sum((r) => r.savingsUsed),
    savingsLeft,
    netCost: Math.max(0, totalGross - totalScholarshipAndGrants),
    totalBorrowingNeed,
    totalPrincipal,
    totalFees: totalPrincipal - totalBorrowingNeed,
    interestDuringSchool,
    balanceAtRepayment,
    monthlyPayment: am ? am.payment : null,
    // Total repaid counts every dollar paid back, including interest accrued in school.
    totalRepaid: am ? am.totalRepaid : null,
    totalInterest: am ? am.totalRepaid - totalPrincipal : null,
    repaymentYears: input.repaymentYears,
    tieredStandardMaxYears: totalPrincipal > 0 ? tieredStandardMaxYears(totalPrincipal) : null,
    flags: capFlags(rows.map((r) => r.grossPrincipal)),
    rateEntered,
  };
}

/** Flags estimated borrowing above the federal professional-student limits. Never advice. */
export function capFlags(annualPrincipal: number[]): CapFlags {
  const total = annualPrincipal.reduce((s, x) => s + x, 0);
  const yearsOverAnnual = annualPrincipal
    .map((p, i) => (p > PROFESSIONAL_LIMITS.annualUnsubsidized + 0.005 ? i + 1 : 0))
    .filter(Boolean);
  return {
    annualOverLimit: yearsOverAnnual.length > 0,
    aggregateOverLimit: total > PROFESSIONAL_LIMITS.aggregate + 0.005,
    lifetimeOverLimit: total > PROFESSIONAL_LIMITS.lifetimeStudentBorrower + 0.005,
    maxAnnualPrincipal: annualPrincipal.length ? Math.max(...annualPrincipal) : 0,
    yearsOverAnnual,
  };
}

/**
 * Cost lines the student left blank (stored as 0). Totals simply leave them out, so the page
 * must say so; without tuition the estimate is not a cost of attendance at all.
 */
export function missingCostLines(costs: Record<CostKey, number>): CostKey[] {
  return COST_KEYS.filter((k) => !costs[k]);
}

/** Comparison rows for up to four scenarios; descriptive only, never a "winner". */
export const MAX_COMPARE = 4;
export type CompareMetric = { key: string; label: string; values: (number | null)[] };

export function compareScenarios(results: ScenarioResult[]): CompareMetric[] {
  if (results.length > MAX_COMPARE) throw new RangeError(`Compare at most ${MAX_COMPARE}`);
  const m = (key: string, label: string, f: (r: ScenarioResult) => number | null) => ({
    key,
    label,
    values: results.map(f),
  });
  return [
    m("gross", "Gross cost (all years)", (r) => r.totalGross),
    m("aid", "Scholarships & grants (all years)", (r) => r.totalScholarshipAndGrants),
    m("net", "Net cost after scholarships & grants", (r) => r.netCost),
    m("support", "Family support & work income", (r) => r.totalSupport),
    m("savings", "Savings used", (r) => r.savingsUsed),
    m("borrow", "Estimated borrowing (principal incl. fee)", (r) => r.totalPrincipal),
    m("schoolInterest", "Interest accrued during school", (r) =>
      r.rateEntered ? r.interestDuringSchool : null,
    ),
    m("monthly", "Estimated monthly payment", (r) => r.monthlyPayment),
    m("repaid", "Estimated total repaid", (r) => r.totalRepaid),
  ];
}

function asList(raw: string | string[] | undefined): string[] {
  if (Array.isArray(raw)) return raw;
  return raw ? [raw] : [];
}

/** Parse `?s=a,b&s=c` into at most MAX_COMPARE unique ids. */
export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const parts = asList(raw)
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  return [...new Set(parts)].slice(0, MAX_COMPARE);
}

export const roundCents = (n: number) => Math.round(n * 100) / 100;
