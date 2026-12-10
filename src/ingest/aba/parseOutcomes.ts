import { parseInteger, parsePercent, parseText, type Cell } from "../normalize";
import { ColumnResolver, headerKey, type Sheet } from "./workbook";

export const PARSER_VERSION_EMPLOYMENT = "aba-employment-v1";
export const PARSER_VERSION_BAR = "aba-bar-v1";

// ── Employment ──────────────────────────────────────────────────────────────

export type EmploymentOutcome = {
  dimension: "status" | "employer_type" | "firm_size" | "funded" | "location";
  category: string;
  label: string;
  ftLt: number | null;
  ftSt: number | null;
  ptLt: number | null;
  ptSt: number | null;
  total: number | null;
  sortOrder: number;
};

export type EmploymentRecord = {
  totalGraduates: number | null;
  employedInForeignCountries: number | null;
  outcomes: EmploymentOutcome[];
};

type Breakdown = {
  category: string;
  label: string;
  prefixes: string[];
  style: "status" | "funded" | "type";
};

/**
 * Categories exactly as defined by the ABA employment questionnaire. Labels follow the ABA's
 * own summary-report wording; categories are never merged.
 */
const STATUS_EMPLOYED: Breakdown[] = [
  {
    category: "bar_passage_required",
    label: "Employed – Bar admission required/anticipated",
    prefixes: ["Employed_BarAdmissionRequired", "Employed_BarPassageRequired"],
    style: "status",
  },
  {
    category: "jd_advantage",
    label: "Employed – J.D. advantage",
    prefixes: ["Employed_JDAdvantage"],
    style: "status",
  },
  {
    category: "law_school_funded",
    label: "Employed – Law school/university funded",
    prefixes: ["Employed_LawSchool"],
    style: "status",
  },
  {
    category: "professional_position",
    label: "Employed – Professional position",
    prefixes: ["Employed_ProfessionPosition", "Employed_ProfessionalPosition"],
    style: "status",
  },
  {
    category: "other_position",
    label: "Employed – Other position",
    prefixes: ["Employed_OtherPosition", "Employed_NonProfessionalPosition"],
    style: "status",
  },
  {
    category: "undeterminable",
    label: "Employed – Undeterminable",
    prefixes: ["Employed_Undeterminable"],
    style: "status",
  },
];

const STATUS_SINGLE: { category: string; label: string; headers: string[] }[] = [
  {
    category: "enrolled_graduate_studies",
    label: "Enrolled in graduate studies",
    headers: ["EnrolledInGraduateStudiesTotal", "EnrolledInGraduateStudies"],
  },
  {
    category: "start_date_deferred",
    label: "Employed – Start date deferred",
    headers: ["EmployedStartDateDeferredTotal", "EmployedStartDateDeferred"],
  },
  {
    category: "unemployed_not_seeking",
    label: "Unemployed – Not seeking",
    headers: ["UnEmployedNotSeekingTotal", "UnemployedNotSeeking"],
  },
  {
    category: "unemployed_seeking",
    label: "Unemployed – Seeking",
    headers: ["UnEmployedSeekingTotal", "UnemployedSeeking"],
  },
  {
    category: "status_unknown",
    label: "Employment status unknown",
    headers: ["EmploymentStatusUnknownTotal", "EmploymentStatusUnknown"],
  },
];

const FUNDED: Breakdown[] = [
  {
    category: "funded_bar_passage_required",
    label: "School-funded – Bar admission required",
    prefixes: ["Funded_BarPassge", "Funded_BarPassage", "Funded_BarAdmission"],
    style: "funded",
  },
  {
    category: "funded_jd_advantage",
    label: "School-funded – J.D. advantage",
    prefixes: ["Funded_JDAdvantage"],
    style: "funded",
  },
  {
    category: "funded_professional_position",
    label: "School-funded – Professional position",
    prefixes: ["Funded_Profession"],
    style: "funded",
  },
  {
    category: "funded_other_position",
    label: "School-funded – Other position",
    prefixes: ["Funded_OtherPosition"],
    style: "funded",
  },
  {
    category: "funded_total",
    label: "School-funded – Total",
    prefixes: ["Funded_Tot"],
    style: "funded",
  },
];

const FIRM_SIZE: Breakdown[] = [
  { category: "firm_solo", label: "Law firm – Solo", prefixes: ["Solo-", "Solo"], style: "type" },
  { category: "firm_1_10", label: "Law firm – 1–10", prefixes: ["1-10-", "1-10"], style: "type" },
  {
    category: "firm_11_25",
    label: "Law firm – 11–25",
    prefixes: ["11-25-", "11-25"],
    style: "type",
  },
  {
    category: "firm_26_50",
    label: "Law firm – 26–50",
    prefixes: ["26-50-", "26-50"],
    style: "type",
  },
  {
    category: "firm_51_100",
    label: "Law firm – 51–100",
    prefixes: ["51-100-", "51-100"],
    style: "type",
  },
  {
    category: "firm_101_250",
    label: "Law firm – 101–250",
    prefixes: ["101-250-", "101-250"],
    style: "type",
  },
  {
    category: "firm_251_500",
    label: "Law firm – 251–500",
    prefixes: ["251-500-", "251-500"],
    style: "type",
  },
  {
    category: "firm_501_plus",
    label: "Law firm – 501+",
    prefixes: ["501Plus-", "501Plus", "501+"],
    style: "type",
  },
  {
    category: "firm_unknown_size",
    label: "Law firm – Unknown size",
    prefixes: ["Unknown-", "Unknown"],
    style: "type",
  },
];

const EMPLOYER_TYPE: Breakdown[] = [
  {
    category: "business_industry",
    label: "Business & industry",
    prefixes: ["BusinessIndustry_"],
    style: "type",
  },
  { category: "government", label: "Government", prefixes: ["Government_"], style: "type" },
  {
    category: "public_interest",
    label: "Public interest",
    prefixes: ["PublicInterest_"],
    style: "type",
  },
  {
    category: "clerkship_federal",
    label: "Federal clerkship",
    prefixes: ["Clerkships_Federal_"],
    style: "type",
  },
  {
    category: "clerkship_state_local",
    label: "State & local clerkship",
    prefixes: ["Clerkships_StateLocal_", "Clerkships_State_"],
    style: "type",
  },
  {
    category: "clerkship_tribal",
    label: "Tribal clerkship",
    prefixes: ["Clerkships_Tribal_"],
    style: "type",
  },
  {
    category: "clerkship_international",
    label: "International clerkship",
    prefixes: ["Clerkships_International_"],
    style: "type",
  },
  {
    category: "clerkship_other",
    label: "Other clerkship",
    prefixes: ["Clerkships_Other_"],
    style: "type",
  },
  { category: "education", label: "Education", prefixes: ["Education_"], style: "type" },
  {
    category: "employer_type_unknown",
    label: "Employer type unknown",
    prefixes: ["EmployerTypeUnknown_"],
    style: "type",
  },
];

function suffixes(style: Breakdown["style"]) {
  if (style === "funded")
    return {
      ftLt: ["FullTimeLongTerm"],
      ftSt: ["FullTimeShortTerm"],
      ptLt: ["PartTimeLongTerm"],
      ptSt: ["PartTimeShortTerm"],
      total: ["TotalEmployed", "Total"],
    };
  return {
    ftLt: ["FTLT"],
    ftSt: ["FTST"],
    ptLt: ["PTLT"],
    ptSt: ["PTST"],
    total: ["Total", "Number"],
  };
}

function breakdownRow(
  c: ColumnResolver,
  r: Cell[],
  b: Breakdown,
  dimension: EmploymentOutcome["dimension"],
  sortOrder: number,
): EmploymentOutcome | null {
  const s = suffixes(b.style);
  const pick = (sfx: string[]) => {
    const cands = b.prefixes.flatMap((p) => sfx.map((x) => `${p}${x}`));
    return c.has(cands) ? parseInteger(c.get(r, cands)) : undefined;
  };
  const ftLt = pick(s.ftLt);
  const ftSt = pick(s.ftSt);
  const ptLt = pick(s.ptLt);
  const ptSt = pick(s.ptSt);
  const total = pick(s.total);
  if ([ftLt, ftSt, ptLt, ptSt, total].every((v) => v === undefined)) return null; // category not in this year's layout
  return {
    dimension,
    category: b.category,
    label: b.label,
    ftLt: ftLt ?? null,
    ftSt: ftSt ?? null,
    ptLt: ptLt ?? null,
    ptSt: ptSt ?? null,
    total: total ?? null,
    sortOrder,
  };
}

/**
 * Builds a school's outcome rows in sheet order. `sortOrder` is a running counter shared by
 * every dimension; breakdown categories consume a number even when absent from this layout.
 */
class OutcomeList {
  readonly rows: EmploymentOutcome[] = [];
  private order = 0;
  private readonly c: ColumnResolver;
  private readonly r: Cell[];

  constructor(c: ColumnResolver, r: Cell[]) {
    this.c = c;
    this.r = r;
  }

  addBreakdowns(list: Breakdown[], dimension: EmploymentOutcome["dimension"]) {
    for (const b of list) {
      const row = breakdownRow(this.c, this.r, b, dimension, this.order++);
      if (row) this.rows.push(row);
    }
  }

  addTotalOnly(
    dimension: EmploymentOutcome["dimension"],
    category: string,
    label: string,
    total: number | null,
  ) {
    this.rows.push({
      dimension,
      category,
      label,
      ftLt: null,
      ftSt: null,
      ptLt: null,
      ptSt: null,
      total,
      sortOrder: this.order++,
    });
  }
}

function employmentOutcomes(c: ColumnResolver, r: Cell[]): EmploymentOutcome[] {
  const list = new OutcomeList(c, r);
  list.addBreakdowns(STATUS_EMPLOYED, "status");
  for (const s of STATUS_SINGLE) {
    if (!c.has(s.headers)) continue;
    list.addTotalOnly("status", s.category, s.label, parseInteger(c.get(r, s.headers)));
  }
  list.addBreakdowns(FIRM_SIZE, "firm_size");
  list.addBreakdowns(EMPLOYER_TYPE, "employer_type");
  list.addBreakdowns(FUNDED, "funded");
  // Top three employment locations as reported by the school.
  for (const [rank, key] of [
    [1, "First"],
    [2, "Second"],
    [3, "Third"],
  ] as const) {
    const state = parseText(c.get(r, [`${key}LargestEmployment`]));
    const count = parseInteger(c.get(r, [`${key}LargestEmploymentTotal`]));
    if (!state) continue;
    list.addTotalOnly("location", `location_${rank}`, titleCaseState(state), count);
  }
  return list.rows;
}

export function parseEmploymentSheet(
  sheet: Sheet,
): { schoolName: string; record: EmploymentRecord }[] {
  const c = new ColumnResolver(sheet.headers);
  const nameIdx = c.find(["SchoolName", "School Name"]);
  if (nameIdx < 0) throw new Error(`Employment sheet "${sheet.name}" has no school-name column`);
  const out: { schoolName: string; record: EmploymentRecord }[] = [];
  for (const r of sheet.rows) {
    const schoolName = parseText(r[nameIdx]);
    if (!schoolName) continue;
    const outcomes = employmentOutcomes(c, r);
    out.push({
      schoolName,
      record: {
        totalGraduates: parseInteger(
          c.get(r, ["Total_GraduatesTotal", "TotalGraduates", "Total_Graduates"]),
        ),
        employedInForeignCountries: parseInteger(c.get(r, ["EmployedInForeignCountries"])),
        outcomes,
      },
    });
  }
  return out;
}

function titleCaseState(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\bOf\b/g, "of");
}

/** Employment-status rows that together account for every graduate exactly once. */
export const STATUS_CATEGORIES_FOR_TOTAL = [
  "bar_passage_required",
  "jd_advantage",
  "law_school_funded",
  "professional_position",
  "other_position",
  "undeterminable",
  "enrolled_graduate_studies",
  "start_date_deferred",
  "unemployed_not_seeking",
  "unemployed_seeking",
  "status_unknown",
] as const;

// ── Bar passage ─────────────────────────────────────────────────────────────

export type FirstTimeBarRecord = {
  graduationYear: number;
  graduates: number | null;
  didNotTake: number | null;
  noInformation: number | null;
  priorYearFirstTimeTakers: number | null;
  tookBeforeGraduation: number | null;
  tookAfterGraduation: number | null;
  takers: number | null;
  passers: number | null;
  alternativePathways: number | null;
  passPct: number | null;
  weightedJurisdictionPct: number | null;
  differencePct: number | null;
  passPctInclAltPathways: number | null;
};

export type JurisdictionRecord = {
  jurisdiction: string;
  takers: number | null;
  passers: number | null;
  passPct: number | null;
  jurisdictionPct: number | null;
  differencePct: number | null;
};

export type UltimateBarRecord = {
  graduationYear: number;
  graduates: number | null;
  takers: number | null;
  passers: number | null;
  passPct: number | null;
  noInformation: number | null;
  didNotTake: number | null;
  alternativePathways: number | null;
  passPctInclAltPathways: number | null;
};

/** Find a header containing a 4-digit year and return that year, e.g. "Graduates In 2025" → 2025. */
function yearInHeaders(headers: string[], pattern: RegExp): number | null {
  for (const h of headers) {
    const m = pattern.exec(h);
    if (m) return Number(m[1]);
  }
  return null;
}

function headerMatching(c: ColumnResolver, headers: string[], pattern: RegExp): string[] {
  return headers.filter((h) => pattern.test(h));
}

export function parseFirstTimeBarSheet(
  sheet: Sheet,
): { schoolName: string; record: FirstTimeBarRecord }[] {
  const c = new ColumnResolver(sheet.headers);
  const nameIdx = c.find(["School Name", "SchoolName"]);
  if (nameIdx < 0) throw new Error(`Bar sheet "${sheet.name}" has no school-name column`);
  const headerYear = yearInHeaders(sheet.headers, /^Graduates In (\d{4})$/i);
  const graduatesHeader = headerMatching(
    c,
    sheet.headers,
    /^(Total Graduates|Graduates In \d{4})$/i,
  );
  const didNotTakeHeader = headerMatching(
    c,
    sheet.headers,
    /^Graduates who did not take the bar( in \d{4})?$/i,
  );
  const altHeader = headerMatching(
    c,
    sheet.headers,
    /^Grads Admitted via (Alternative Pathways|Diploma Privilege)/i,
  );
  const inclAltHeader = headerMatching(c, sheet.headers, /^Pass % including/i);
  const out: { schoolName: string; record: FirstTimeBarRecord }[] = [];
  for (const r of sheet.rows) {
    const schoolName = parseText(r[nameIdx]);
    if (!schoolName) continue;
    const graduationYear = parseInteger(c.get(r, ["Graduate Year"])) ?? headerYear;
    // Footnote rows carry text in the name column but no year or counts.
    if (!graduationYear) continue;
    out.push({
      schoolName,
      record: {
        graduationYear,
        graduates: parseInteger(c.get(r, graduatesHeader)),
        didNotTake: parseInteger(c.get(r, didNotTakeHeader)),
        noInformation: parseInteger(c.get(r, ["Graduates with No Information"])),
        priorYearFirstTimeTakers: parseInteger(c.get(r, ["First Time Takers from Prior Years"])),
        tookBeforeGraduation: parseInteger(
          c.get(r, ["Graduates who took bar exam before graduation", "Number of Early-Takers"]),
        ),
        tookAfterGraduation: parseInteger(
          c.get(r, ["Graduates who took bar exam after graduation"]),
        ),
        takers: parseInteger(c.get(r, ["Total First Time Takers"])),
        passers: parseInteger(c.get(r, ["Total First Time Passers"])),
        alternativePathways: parseInteger(c.get(r, altHeader)),
        passPct: parsePercent(c.get(r, ["AvgSchoolPassPercent*", "AvgSchoolPassPercent"])),
        weightedJurisdictionPct: parsePercent(
          c.get(r, ["AvgStatePassPercent**", "AvgStatePassPercent"]),
        ),
        differencePct: parsePercent(
          c.get(r, ["TotalDifferencePercent***", "TotalDifferencePercent"]),
        ),
        passPctInclAltPathways: parsePercent(c.get(r, inclAltHeader)),
      },
    });
  }
  return requireRows(out, sheet);
}

function requireRows<T>(rows: T[], sheet: Sheet): T[] {
  if (rows.length === 0) throw new Error(`Sheet "${sheet.name}" produced no school rows`);
  return rows;
}

export function parseJurisdictionSheet(
  sheet: Sheet,
): { schoolName: string; record: JurisdictionRecord }[] {
  const c = new ColumnResolver(sheet.headers);
  const nameIdx = c.find(["SchoolName", "School Name"]);
  if (nameIdx < 0) throw new Error(`Jurisdiction sheet "${sheet.name}" has no school-name column`);
  const out: { schoolName: string; record: JurisdictionRecord }[] = [];
  for (const r of sheet.rows) {
    const schoolName = parseText(r[nameIdx]);
    const jurisdiction = parseText(c.get(r, ["Jurisdiction"]));
    if (!schoolName || !jurisdiction) continue;
    out.push({
      schoolName,
      record: {
        jurisdiction: titleCaseState(jurisdiction),
        takers: parseInteger(c.get(r, ["Takers"])),
        passers: parseInteger(c.get(r, ["Passers"])),
        passPct: parsePercent(c.get(r, ["PassPer"])),
        jurisdictionPct: parsePercent(c.get(r, ["StatePer"])),
        differencePct: parsePercent(c.get(r, ["Diff"])),
      },
    });
  }
  return out;
}

export function parseUltimateBarSheet(
  sheet: Sheet,
): { schoolName: string; record: UltimateBarRecord }[] {
  const c = new ColumnResolver(sheet.headers);
  const nameIdx = c.find(["School Name", "SchoolName"]);
  if (nameIdx < 0) throw new Error(`Ultimate bar sheet "${sheet.name}" has no school-name column`);
  const headerYear = yearInHeaders(sheet.headers, /^(\d{4}) Graduates$/i);
  const byPattern = (re: RegExp) => headerMatching(c, sheet.headers, re);
  const H = {
    graduates: byPattern(/^(No\. of Graduates|\d{4} Graduates)$/i),
    takers: byPattern(/^(No\. of Takers|\d{4} Takers)$/i),
    passers: byPattern(/^(No\. of Passers|\d{4} Passers)$/i),
    noInfo: byPattern(/^(No\. of Graduates|\d{4} Graduates) with no information$/i),
    didNotTake: byPattern(/^(No\. of Graduates|\d{4} Graduates) who did not take the bar$/i),
    alt: byPattern(
      /^(No\. of Graduates|\d{4} Graduates) with (Alternative Pathways|Diploma Privilege)/i,
    ),
    inclAlt: byPattern(/^Pass % \(including/i),
  };
  const out: { schoolName: string; record: UltimateBarRecord }[] = [];
  for (const r of sheet.rows) {
    const schoolName = parseText(r[nameIdx]);
    if (!schoolName) continue;
    const graduationYear = parseInteger(c.get(r, ["Graduate Year"])) ?? headerYear;
    if (!graduationYear) continue; // footnote row
    out.push({
      schoolName,
      record: {
        graduationYear,
        graduates: parseInteger(c.get(r, H.graduates)),
        takers: parseInteger(c.get(r, H.takers)),
        passers: parseInteger(c.get(r, H.passers)),
        passPct: parsePercent(c.get(r, ["%Passers"])),
        noInformation: parseInteger(c.get(r, H.noInfo)),
        didNotTake: parseInteger(c.get(r, H.didNotTake)),
        alternativePathways: parseInteger(c.get(r, H.alt)),
        passPctInclAltPathways: parsePercent(c.get(r, H.inclAlt)),
      },
    });
  }
  return requireRows(out, sheet);
}

/** Identify which first-time sheet is the primary cohort when a workbook holds several. */
export function classifyBarSheets(sheets: Sheet[]): {
  firstTime: Sheet[];
  jurisdiction: Sheet[];
  ultimate: Sheet[];
} {
  const firstTime: Sheet[] = [];
  const jurisdiction: Sheet[] = [];
  const ultimate: Sheet[] = [];
  for (const s of sheets) {
    const keys = new Set(s.headers.map(headerKey));
    if (keys.has("jurisdiction")) jurisdiction.push(s);
    else if (keys.has("totalfirsttimetakers")) firstTime.push(s);
    else if (keys.has("passers") || [...keys].some((k) => k.endsWith("takers"))) ultimate.push(s);
  }
  return { firstTime, jurisdiction, ultimate };
}
