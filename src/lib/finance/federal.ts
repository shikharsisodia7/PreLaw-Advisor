/**
 * Federal Student Aid figures used by the financial planner. Every value here was read on
 * studentaid.gov on 2026-12-05 and is quoted in the project's research notes. Nothing in this
 * file is a quote, an offer or advice: the planner shows these figures as references and lets
 * the student decide whether to use them.
 */

export const FSA_RETRIEVED_ON = "2026-12-05";

export const FSA_URLS = {
  interestRates: "https://studentaid.gov/understand-aid/types/loans/interest-rates",
  gradPlus: "https://studentaid.gov/understand-aid/types/loans/plus/grad",
  definitions: "https://studentaid.gov/announcements-events/big-updates/definitions",
  bigUpdates: "https://studentaid.gov/announcements-events/big-updates",
  repaymentPlans: "https://studentaid.gov/manage-loans/repayment/plans",
} as const;

/** Direct Unsubsidized Loans for graduate or professional students, first disbursed 7/1/2026–6/30/2027. */
export const DIRECT_UNSUB_GRAD_2026_27 = {
  label:
    "Direct Unsubsidized Loan (graduate or professional), first disbursed July 1, 2026 – June 30, 2027",
  interestRatePct: 8.07,
  /** Loan fee for Direct Subsidized and Unsubsidized Loans first disbursed 10/1/2020 – 10/1/2027. */
  originationFeePct: 1.057,
  sourceUrl: FSA_URLS.interestRates,
  retrievedOn: FSA_RETRIEVED_ON,
} as const;

/** Direct PLUS (graduate/professional) 2026–27 figures, shown for reference only. */
export const DIRECT_PLUS_2026_27 = {
  interestRatePct: 9.07,
  originationFeePct: 4.228,
  sourceUrl: FSA_URLS.interestRates,
  retrievedOn: FSA_RETRIEVED_ON,
} as const;

/** Limits for professional students (J.D. is on the list) without the interim exception. */
export const PROFESSIONAL_LIMITS = {
  annualUnsubsidized: 50_000,
  aggregate: 200_000,
  lifetimeStudentBorrower: 257_500,
  sourceUrl: FSA_URLS.definitions,
  retrievedOn: FSA_RETRIEVED_ON,
} as const;

/**
 * Tiered Standard Plan maximum repayment period by total Direct Loan principal (loans made on or
 * after July 1, 2026). Shown as information; the planner never picks a plan for the student.
 */
export const TIERED_STANDARD_TERMS: { below: number | null; years: number }[] = [
  { below: 25_000, years: 10 },
  { below: 50_000, years: 15 },
  { below: 100_000, years: 20 },
  { below: null, years: 25 },
];

export function tieredStandardMaxYears(principal: number): number {
  for (const t of TIERED_STANDARD_TERMS)
    if (t.below === null || principal < t.below) return t.years;
  return 25;
}

/** Plain-language summary lines of the 2026 federal loan changes, each with its source. */
export const FEDERAL_CHANGES_2026: { text: string; url: string }[] = [
  {
    text: "Grad PLUS loans are ending for graduate and professional students. Starting July 1, 2026, only students who qualify for a limited exception (enrolled in the same program at the same school as of June 30, 2026, with a Direct Loan for that program borrowed before July 1, 2026, and no break in enrollment) can keep borrowing Direct PLUS Loans, for up to their expected time to credential.",
    url: FSA_URLS.gradPlus,
  },
  {
    text: "For professional students without the interim exception (law, J.D., is on the professional list), the annual Direct Unsubsidized limit is $50,000 and the aggregate limit is $200,000 minus any amount received as a graduate student. A lifetime maximum of $257,500 applies to student borrowers.",
    url: FSA_URLS.definitions,
  },
  {
    text: "Borrowing above these limits would have to come from other sources. Federal Student Aid does not offer Grad PLUS to new professional borrowers.",
    url: FSA_URLS.definitions,
  },
  {
    text: "Borrowers with any loan first disbursed on or after July 1, 2026 have access only to the Repayment Assistance Plan (RAP) and/or the Tiered Standard Plan for all of their Direct Loans.",
    url: FSA_URLS.definitions,
  },
  {
    text: "On June 24, 2026 the U.S. District Court for the District of Columbia preliminarily stayed part of the Department of Education's professional degree definition, and on Oct. 16, 2026 the U.S. District Court for the District of Oregon granted a preliminary injunction regarding it. Confirm your program's status with your school's financial aid office.",
    url: FSA_URLS.definitions,
  },
];
