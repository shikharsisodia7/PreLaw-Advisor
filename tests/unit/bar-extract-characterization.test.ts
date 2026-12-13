import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ChartRemark, ParsedChart } from "@/ingest/bar/comp-guide";
import {
  COMP_GUIDE_CHARTS,
  extractBarRequirements,
  type ChartKey,
} from "@/ingest/bar/requirements-extract";
import { BAR_JURISDICTIONS } from "@/lib/bar/catalog";
import { seeded } from "../support/regex-equivalence";

/**
 * `extractBarRequirements` was split into one helper per requirement (Sonar S3776). This test
 * pins what it returns: it builds every chart from cells drawn at random from the values NCBE
 * prints (and some it does not), runs the extraction, and compares a hash of all the results
 * with the hash the function gave before it was split. A change in any fact, gap, problem or
 * remark fingerprint changes the hash.
 */
const HEADERS: Record<ChartKey, string[]> = {
  "chart-1": ["Registration of law students required?"],
  "chart-2": [
    "Is there a separate entity?",
    "Must applicants be approved for character and fitness before the exam?",
    "Are published character and fitness standards available?",
  ],
  "chart-3": [
    "Is eligibility limited to graduates of ABA-approved law schools?",
    "Other means of eligibility",
    "Additional requirements",
  ],
  "chart-4": [
    "Are graduates of foreign law schools eligible?",
    "Additional requirements",
    "Is an LLM alone sufficient?",
  ],
  "chart-5": [
    "Date of first UBE administration",
    "Minimum passing UBE score",
    "Time limit for accepting a transferred UBE score",
    "Is concurrent application allowed?",
  ],
  "chart-6": ["MPRE time parameters"],
  "chart-9": [
    "Multistate Bar Examination (MBE)",
    "Multistate Essay Examination (MEE)",
    "Multistate Performance Test (MPT)",
    "Jurisdiction-drafted component",
  ],
  "chart-10": ["MPRE time parameters"],
  "chart-14": [
    "Does the jurisdiction provide for admission on motion?",
    "Number of years of practice",
    "Definition of practice",
  ],
  "chart-15": ["Must the applicant be a graduate of an ABA-approved law school?", "Reciprocity?"],
  "chart-17": [
    "Date of first NextGen administration",
    "Minimum passing NextGen score",
    "Date accepting transferred NextGen scores",
  ],
};

const CELLS = [
  "Yes",
  "No",
  "yes",
  "NO",
  "—",
  "-",
  "",
  "Yes (see supplemental remarks)",
  "See supplemental remarks",
  "(see suppl. remarks)",
  "Not required",
  "Limited basis",
  "Yes, on a limited basis",
  "36 months",
  "5 years",
  "3/5 years",
  "2 years / 5 years",
  "25 months (see suppl. remarks)",
  "260",
  "266",
  "260/266",
  "TBA",
  "tba",
  "July 2011",
  "February 2026",
  "July 2028",
  "Summer",
  "5 of past 7",
  "3",
  "3 of the 5 years preceding the date of the application",
  "Law office study, clerkship",
  "Non-ABA-approved law school; law office study; gov't attorney",
  "Legal education in common law principles with practice time of at least 3 years, or an LLM",
];

const QUESTIONS = ["What is the time limit?", "Are there exceptions?"];

function charts(random: () => number): Partial<Record<ChartKey, ParsedChart>> {
  const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;
  const out: Partial<Record<ChartKey, ParsedChart>> = {};
  for (const key of Object.keys(COMP_GUIDE_CHARTS) as ChartKey[]) {
    if (random() < 0.1) continue;
    const rows: string[][] = [];
    const remarks: ChartRemark[] = [];
    for (const j of BAR_JURISDICTIONS) {
      if (random() < 0.3) continue;
      rows.push([j.name, ...HEADERS[key].map(() => pick(CELLS))]);
      if (random() < 0.2)
        remarks.push({ question: pick(QUESTIONS), jurisdiction: j.name, text: pick(CELLS) });
    }
    if (random() < 0.1) rows.push(["Atlantis", ...HEADERS[key].map(() => pick(CELLS))]);
    out[key] = {
      title: `Chart ${key}`,
      modifiedOn: random() < 0.5 ? "2026-11-02" : null,
      table: random() < 0.05 ? null : { headers: ["Jurisdiction", ...HEADERS[key]], rows },
      remarks,
    };
  }
  return out;
}

describe("extractBarRequirements gives what it gave before it was split", () => {
  it("on 300 generated sets of charts", () => {
    const random = seeded(20261213);
    const hash = createHash("sha256");
    for (let i = 0; i < 300; i++)
      hash.update(JSON.stringify(extractBarRequirements(charts(random), "2026-12-13")));
    expect(hash.digest("hex")).toBe(
      "bb841a99dc59471b0c50997b95299b6a23fc87460c830c784a00055344224b6c",
    );
  });
});
