import type { ScenarioInput } from "./math";

/** The stored columns the calculator reads (a subset of `financial_scenarios`). */
export type ScenarioRow = {
  years: number;
  tuitionAnnual: number;
  feesAnnual: number;
  housingAnnual: number;
  foodPersonalAnnual: number;
  transportationAnnual: number;
  booksAnnual: number;
  healthInsuranceAnnual: number;
  otherAnnual: number;
  annualIncreasePct: number;
  scholarshipAnnual: number;
  grantsAnnual: number;
  savingsTotal: number;
  familySupportAnnual: number;
  workIncomeAnnual: number;
  loanInterestRatePct: number | null;
  loanOriginationFeePct: number | null;
  repaymentYears: number;
};

export function toScenarioInput(r: ScenarioRow): ScenarioInput {
  const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
  const opt = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    years: Number(r.years),
    costs: {
      tuition: num(r.tuitionAnnual),
      fees: num(r.feesAnnual),
      housing: num(r.housingAnnual),
      foodPersonal: num(r.foodPersonalAnnual),
      transportation: num(r.transportationAnnual),
      books: num(r.booksAnnual),
      healthInsurance: num(r.healthInsuranceAnnual),
      other: num(r.otherAnnual),
    },
    annualIncreasePct: num(r.annualIncreasePct),
    scholarshipAnnual: num(r.scholarshipAnnual),
    grantsAnnual: num(r.grantsAnnual),
    familySupportAnnual: num(r.familySupportAnnual),
    workIncomeAnnual: num(r.workIncomeAnnual),
    savingsTotal: num(r.savingsTotal),
    loanInterestRatePct: opt(r.loanInterestRatePct),
    loanOriginationFeePct: opt(r.loanOriginationFeePct),
    repaymentYears: Number(r.repaymentYears),
  };
}

/** Form field names, labels and limits shared by the form and the server action. */
export const MONEY_FIELDS = [
  { name: "tuitionAnnual", label: "Tuition", max: 500_000, group: "cost" },
  { name: "feesAnnual", label: "Fees", max: 200_000, group: "cost" },
  { name: "housingAnnual", label: "Housing", max: 200_000, group: "cost" },
  { name: "foodPersonalAnnual", label: "Food & personal", max: 200_000, group: "cost" },
  { name: "transportationAnnual", label: "Transportation", max: 100_000, group: "cost" },
  { name: "booksAnnual", label: "Books & supplies", max: 50_000, group: "cost" },
  { name: "healthInsuranceAnnual", label: "Health insurance", max: 50_000, group: "cost" },
  { name: "otherAnnual", label: "Other costs", max: 200_000, group: "cost" },
  { name: "scholarshipAnnual", label: "Scholarship per year", max: 500_000, group: "aid" },
  { name: "grantsAnnual", label: "Grants per year", max: 500_000, group: "aid" },
  { name: "familySupportAnnual", label: "Family support per year", max: 500_000, group: "support" },
  { name: "workIncomeAnnual", label: "Work income per year", max: 500_000, group: "support" },
  { name: "savingsTotal", label: "Savings (total, all years)", max: 5_000_000, group: "support" },
] as const;
export type MoneyField = (typeof MONEY_FIELDS)[number]["name"];
