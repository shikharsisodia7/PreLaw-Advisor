import { describe, expect, it } from "vitest";
import {
  DIRECT_UNSUB_GRAD_2026_27,
  PROFESSIONAL_LIMITS,
  tieredStandardMaxYears,
} from "@/lib/finance/federal";
import {
  amortization,
  capFlags,
  compareScenarios,
  costInYear,
  evaluateScenario,
  grossUpForFee,
  missingCostLines,
  monthlyPayment,
  parseCompareIds,
  roundCents,
  simpleInterest,
  type ScenarioInput,
} from "@/lib/finance/math";
import { toScenarioInput } from "@/lib/finance/scenario";
import { scholarshipTracking } from "@/lib/scholarships/tracking";
import type { SavedScholarshipStatus } from "@/db/schema/scholarships";

const zeroCosts = {
  tuition: 0,
  fees: 0,
  housing: 0,
  foodPersonal: 0,
  transportation: 0,
  books: 0,
  healthInsurance: 0,
  other: 0,
};
const base = (over: Partial<ScenarioInput> = {}): ScenarioInput => ({
  years: 3,
  costs: { ...zeroCosts },
  annualIncreasePct: 0,
  scholarshipAnnual: 0,
  grantsAnnual: 0,
  familySupportAnnual: 0,
  workIncomeAnnual: 0,
  savingsTotal: 0,
  loanInterestRatePct: null,
  loanOriginationFeePct: null,
  repaymentYears: 10,
  ...over,
});

describe("amortization", () => {
  it("matches a hand-computed case: $10,000 at 6% over 10 years", () => {
    // r = 0.005, n = 120: 10000 * 0.005 / (1 - 1.005^-120) = 111.0205…
    expect(roundCents(monthlyPayment(10_000, 6, 10))).toBe(111.02);
    const a = amortization(10_000, 6, 10);
    expect(roundCents(a.totalRepaid)).toBe(13322.46);
    expect(roundCents(a.totalInterest)).toBe(3322.46);
  });
  it("matches a second case: $100,000 at 8.07% over 10 years", () => {
    // r = 0.08070/12 = 0.006725; (1+r)^120 ≈ 2.2353, so payment = 672.50 / (1 - 1/2.2353) ≈ 1216.98
    expect(roundCents(monthlyPayment(100_000, 8.07, 10))).toBeCloseTo(1216.98, 1);
  });
  it("divides evenly at 0% interest", () => {
    expect(monthlyPayment(12_000, 0, 10)).toBe(100);
    expect(amortization(12_000, 0, 10).totalInterest).toBe(0);
  });
  it("returns 0 for no principal and rejects bad input", () => {
    expect(monthlyPayment(0, 7, 10)).toBe(0);
    expect(() => monthlyPayment(-1, 5, 10)).toThrow(RangeError);
    expect(() => monthlyPayment(1000, 5, 0)).toThrow(RangeError);
  });
});

describe("origination fee gross-up", () => {
  it("grosses up so the disbursed amount covers the need", () => {
    const p = grossUpForFee(50_000, 1.057);
    expect(roundCents(p * (1 - 0.01057))).toBe(50_000);
    expect(roundCents(p)).toBe(50534.15);
  });
  it("is the identity with no fee", () => {
    expect(grossUpForFee(1234, null)).toBe(1234);
    expect(grossUpForFee(1234, 0)).toBe(1234);
  });
});

describe("annual increase", () => {
  it("compounds from year 2", () => {
    expect(costInYear(10_000, 3, 1)).toBe(10_000);
    expect(roundCents(costInYear(10_000, 3, 2))).toBe(10_300);
    expect(roundCents(costInYear(10_000, 3, 3))).toBe(10_609);
  });
  it("applies to every cost line in a scenario", () => {
    const r = evaluateScenario(
      base({ costs: { ...zeroCosts, tuition: 50_000, housing: 20_000 }, annualIncreasePct: 5 }),
    );
    expect(r.years.map((y) => roundCents(y.gross))).toEqual([70_000, 73_500, 77_175]);
    expect(roundCents(r.totalGross)).toBe(220_675);
  });
});

describe("net cost and borrowing", () => {
  it("never produces negative borrowing when aid exceeds cost", () => {
    const r = evaluateScenario(
      base({
        costs: { ...zeroCosts, tuition: 30_000 },
        scholarshipAnnual: 45_000,
        grantsAnnual: 5_000,
      }),
    );
    expect(r.years.every((y) => y.borrowingNeed === 0)).toBe(true);
    expect(r.netCost).toBe(0);
    expect(r.totalPrincipal).toBe(0);
  });
  it("uses savings in year 1 first and carries the rest forward", () => {
    const r = evaluateScenario(
      base({ costs: { ...zeroCosts, tuition: 20_000 }, savingsTotal: 30_000 }),
    );
    expect(r.years.map((y) => y.savingsUsed)).toEqual([20_000, 10_000, 0]);
    expect(r.years.map((y) => y.borrowingNeed)).toEqual([0, 10_000, 20_000]);
    expect(r.savingsLeft).toBe(0);
  });
  it("subtracts scholarship, grants, support and work income each year", () => {
    const r = evaluateScenario(
      base({
        costs: { ...zeroCosts, tuition: 60_000, housing: 20_000 },
        scholarshipAnnual: 20_000,
        grantsAnnual: 5_000,
        familySupportAnnual: 5_000,
        workIncomeAnnual: 2_000,
      }),
    );
    expect(r.years[0]!.borrowingNeed).toBe(48_000);
    expect(r.netCost).toBe(3 * 55_000);
    expect(r.totalBorrowingNeed).toBe(144_000);
  });
  it("accrues simple in-school interest from each disbursement and amortizes the balance", () => {
    const r = evaluateScenario(
      base({
        costs: { ...zeroCosts, tuition: 10_000 },
        loanInterestRatePct: 6,
        loanOriginationFeePct: 0,
      }),
    );
    // Year 1 accrues 3 years, year 2 two, year 3 one: 10000*0.06*(3+2+1) = 3600.
    expect(roundCents(r.interestDuringSchool)).toBe(3600);
    expect(roundCents(simpleInterest(10_000, 6, 3))).toBe(1800);
    expect(roundCents(r.balanceAtRepayment)).toBe(33_600);
    expect(roundCents(r.monthlyPayment!)).toBe(roundCents(monthlyPayment(33_600, 6, 10)));
    expect(roundCents(r.totalInterest!)).toBe(roundCents(r.totalRepaid! - 30_000));
  });
  it("leaves repayment figures blank when no rate was entered", () => {
    const r = evaluateScenario(base({ costs: { ...zeroCosts, tuition: 10_000 } }));
    expect(r.rateEntered).toBe(false);
    expect(r.monthlyPayment).toBeNull();
    expect(r.totalRepaid).toBeNull();
  });
  it("maps stored rows (numeric strings included) to calculator input", () => {
    const input = toScenarioInput({
      years: 3,
      tuitionAnnual: 1,
      feesAnnual: 2,
      housingAnnual: 3,
      foodPersonalAnnual: 4,
      transportationAnnual: 5,
      booksAnnual: 6,
      healthInsuranceAnnual: 7,
      otherAnnual: 8,
      annualIncreasePct: "2.50" as unknown as number,
      scholarshipAnnual: 0,
      grantsAnnual: 0,
      savingsTotal: 0,
      familySupportAnnual: 0,
      workIncomeAnnual: 0,
      loanInterestRatePct: null,
      loanOriginationFeePct: "1.057" as unknown as number,
      repaymentYears: 10,
    });
    expect(input.annualIncreasePct).toBe(2.5);
    expect(input.loanOriginationFeePct).toBe(1.057);
    expect(input.loanInterestRatePct).toBeNull();
  });
});

describe("federal limit flags", () => {
  it("flags annual borrowing above $50,000 and aggregate above $200,000", () => {
    expect(capFlags([50_000, 50_000]).annualOverLimit).toBe(false);
    const f = capFlags([40_000, 60_000, 70_000, 45_000]);
    expect(f.annualOverLimit).toBe(true);
    expect(f.yearsOverAnnual).toEqual([2, 3]);
    expect(f.aggregateOverLimit).toBe(true);
    expect(capFlags([66_000, 66_000, 66_000]).aggregateOverLimit).toBe(false);
    expect(capFlags([100_000, 100_000, 60_000]).lifetimeOverLimit).toBe(true);
  });
  it("counts the origination fee in principal when checking the annual limit", () => {
    const r = evaluateScenario(
      base({
        costs: { ...zeroCosts, tuition: 50_000 },
        loanInterestRatePct: DIRECT_UNSUB_GRAD_2026_27.interestRatePct,
        loanOriginationFeePct: DIRECT_UNSUB_GRAD_2026_27.originationFeePct,
      }),
    );
    expect(r.flags.annualOverLimit).toBe(true);
    expect(r.flags.aggregateOverLimit).toBe(false);
  });
  it("uses the verified 2026-27 figures", () => {
    expect(DIRECT_UNSUB_GRAD_2026_27.interestRatePct).toBe(8.07);
    expect(DIRECT_UNSUB_GRAD_2026_27.originationFeePct).toBe(1.057);
    expect(PROFESSIONAL_LIMITS).toMatchObject({
      annualUnsubsidized: 50_000,
      aggregate: 200_000,
      lifetimeStudentBorrower: 257_500,
    });
    expect(DIRECT_UNSUB_GRAD_2026_27.sourceUrl).toMatch(/^https:\/\/studentaid\.gov\//);
  });
  it("reports the Tiered Standard Plan maximum term", () => {
    expect(tieredStandardMaxYears(24_999)).toBe(10);
    expect(tieredStandardMaxYears(25_000)).toBe(15);
    expect(tieredStandardMaxYears(99_999)).toBe(20);
    expect(tieredStandardMaxYears(100_000)).toBe(25);
  });
});

describe("comparison helpers", () => {
  it("builds rows for up to four scenarios", () => {
    const a = evaluateScenario(base({ costs: { ...zeroCosts, tuition: 10_000 } }));
    const rows = compareScenarios([a, a]);
    expect(rows.find((r) => r.key === "gross")!.values).toEqual([30_000, 30_000]);
    expect(rows.find((r) => r.key === "monthly")!.values).toEqual([null, null]);
    expect(() => compareScenarios([a, a, a, a, a])).toThrow(RangeError);
  });
  it("parses ids from comma lists and repeated params, capped at four", () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    expect(parseCompareIds(`${id(1)},${id(2)}`)).toEqual([id(1), id(2)]);
    expect(parseCompareIds([id(1), `${id(1)},${id(3)}`, "junk"])).toEqual([id(1), id(3)]);
    expect(parseCompareIds([1, 2, 3, 4, 5].map(id).join(","))).toHaveLength(4);
    expect(parseCompareIds(undefined)).toEqual([]);
  });
});

describe("calculator edge cases", () => {
  it("returns all zeros for an empty scenario and never divides by zero", () => {
    const r = evaluateScenario(base({ loanInterestRatePct: 0, loanOriginationFeePct: 0 }));
    expect(r.totalGross).toBe(0);
    expect(r.totalPrincipal).toBe(0);
    expect(r.interestDuringSchool).toBe(0);
    expect(r.monthlyPayment).toBe(0);
    expect(r.totalRepaid).toBe(0);
    expect(r.totalInterest).toBe(0);
    expect(r.tieredStandardMaxYears).toBeNull();
    expect(r.flags.annualOverLimit).toBe(false);
  });

  it("rejects negative or non-finite inputs instead of producing negative totals", () => {
    const tuitionNeg = base({ costs: { ...zeroCosts, tuition: -1 } });
    expect(() => evaluateScenario(tuitionNeg)).toThrow(RangeError);
    expect(() => evaluateScenario(base({ scholarshipAnnual: -500 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ savingsTotal: -1 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ annualIncreasePct: -3 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ loanInterestRatePct: -1 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ costs: { ...zeroCosts, fees: Number.NaN } }))).toThrow(
      RangeError,
    );
    expect(() => grossUpForFee(1000, 100)).toThrow(RangeError);
    expect(() => grossUpForFee(1000, -1)).toThrow(RangeError);
  });

  it("at 0% interest accrues nothing in school and repays principal in equal payments", () => {
    const r = evaluateScenario(
      base({
        costs: { ...zeroCosts, tuition: 40_000 },
        loanInterestRatePct: 0,
        loanOriginationFeePct: 0,
      }),
    );
    expect(r.rateEntered).toBe(true);
    expect(r.interestDuringSchool).toBe(0);
    expect(r.balanceAtRepayment).toBe(120_000);
    expect(r.monthlyPayment).toBe(1000); // 120,000 / 120 months
    expect(r.totalInterest).toBe(0);
  });

  it("names missing cost lines, tuition first, and leaves them out of totals", () => {
    const costs = { ...zeroCosts, housing: 20_000 };
    expect(missingCostLines(costs)).toEqual([
      "tuition",
      "fees",
      "foodPersonal",
      "transportation",
      "books",
      "healthInsurance",
      "other",
    ]);
    const r = evaluateScenario(base({ costs }));
    expect(r.totalGross).toBe(60_000);
    expect(
      missingCostLines({
        ...zeroCosts,
        tuition: 1,
        fees: 1,
        housing: 1,
        foodPersonal: 1,
        transportation: 1,
        books: 1,
        healthInsurance: 1,
        other: 1,
      }),
    ).toEqual([]);
  });

  it("models multi-year and part-time programs (4 to 6 years) and refuses others", () => {
    const four = evaluateScenario(
      base({ years: 4, costs: { ...zeroCosts, tuition: 30_000 }, annualIncreasePct: 3 }),
    );
    expect(four.years).toHaveLength(4);
    // 30000 * (1 + 1.03 + 1.03^2 + 1.03^3) = 125,508.81
    expect(roundCents(four.totalGross)).toBe(125_508.81);
    const six = evaluateScenario(
      base({
        years: 6,
        costs: { ...zeroCosts, tuition: 10_000 },
        loanInterestRatePct: 5,
        loanOriginationFeePct: 0,
      }),
    );
    // Year 1 accrues 6 years ... year 6 one year: 10000 * 0.05 * (6+5+4+3+2+1) = 10,500.
    expect(roundCents(six.interestDuringSchool)).toBe(10_500);
    expect(() => evaluateScenario(base({ years: 7 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ years: 0 }))).toThrow(RangeError);
    expect(() => evaluateScenario(base({ years: 2.5 }))).toThrow(RangeError);
  });

  it("matches a hand-computed 10-year standard plan including in-school interest and fee", () => {
    // One year of $20,000 need, 1.057% fee: principal = 20000 / 0.98943 = 20,213.66.
    // Interest for one year at 8.07%: 1,631.24. Balance 21,844.90.
    // r = 0.08070/12, n = 120: payment = 21844.90 * r / (1 - (1 + r)^-120) = 265.85.
    const r = evaluateScenario(
      base({
        years: 1,
        costs: { ...zeroCosts, tuition: 20_000 },
        loanInterestRatePct: 8.07,
        loanOriginationFeePct: 1.057,
      }),
    );
    expect(roundCents(r.totalPrincipal)).toBe(20_213.66);
    expect(roundCents(r.interestDuringSchool)).toBe(1631.24);
    expect(roundCents(r.balanceAtRepayment)).toBe(21_844.9);
    expect(roundCents(r.monthlyPayment!)).toBe(265.85);
  });

  it("rounds to cents for display and keeps full precision inside", () => {
    expect(roundCents(111.0205)).toBe(111.02);
    expect(roundCents(0.125)).toBe(0.13);
    // Year rows are not rounded before summing, so totals do not drift.
    const r = evaluateScenario(
      base({ costs: { ...zeroCosts, tuition: 333.33 }, annualIncreasePct: 1.5 }),
    );
    const sum = r.years.reduce((t, y) => t + y.gross, 0);
    expect(r.totalGross).toBe(sum);
  });
});

describe("saved scholarships in financial planning", () => {
  const row = (
    id: string,
    status: SavedScholarshipStatus,
    awardAmountUsd: number | null = null,
  ) => ({
    id,
    status,
    awardAmountUsd,
    name: `Scholarship ${id}`,
  });
  it("sums only amounts the student entered on awarded rows", () => {
    const t = scholarshipTracking([
      row("a", "awarded", 5000),
      row("b", "awarded", null),
      row("c", "submitted", null),
      row("d", "interested"),
      row("e", "preparing"),
      row("f", "not_awarded"),
    ]);
    expect(t.awarded.map((r) => r.id)).toEqual(["a", "b"]);
    expect(t.awardedTotal).toBe(5000);
    expect(t.awardedWithoutAmount).toBe(1);
    expect(t.inProgress.map((r) => r.id)).toEqual(["c", "d", "e"]);
    expect(t.notAwarded).toBe(1);
  });
  it("treats an applied-for scholarship as an application, never as aid", () => {
    const t = scholarshipTracking([row("x", "submitted", 10_000)]);
    expect(t.awardedTotal).toBe(0);
    expect(t.inProgress).toHaveLength(1);
  });
});
