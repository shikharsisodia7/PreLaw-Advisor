import {
  nonZero,
  parseDecimal,
  parseInteger,
  parseMoney,
  parsePercent,
  parseText,
  parseYesNo,
  type Cell,
} from "../normalize";
import { ColumnResolver, type Sheet } from "./workbook";

export const PARSER_VERSION_509 = "aba509-v2";

/** Report years whose compilation layout this parser understands. */
export const SUPPORTED_509_YEARS = { min: 2017, max: 2030 } as const;

export const SECTION_NAMES = {
  basics: "The Basics/Academic Calendar",
  firstYear: "First Year Class",
  curricular: "Curricular Offerings",
  faculty: "Faculty Resources",
  enrollment: "JD Enrollment and Ethnicity",
  grants: "Grants and Scholarships",
  tuition: "Tuitions and Fees/Living Expenses/Cond. Scholarships",
  attrition: "Attrition",
  transfers: "Transfers",
} as const;

export type SectionKey = keyof typeof SECTION_NAMES;

const SCHOOL_NAME = ["SchoolName", "School List", "School Name"];

type Cohort = "all" | "full_time" | "part_time";
const COHORT_TOKENS: Record<Cohort, string> = { all: "all", full_time: "ft", part_time: "pt" };
type Pct = 25 | 50 | 75;
const PCTS: Pct[] = [25, 50, 75];

function pctTokens(p: Pct): string[] {
  return p === 50 ? ["50", "med"] : [String(p)];
}

// ── Header candidate builders (see docs/data-sources.md for the header history) ──

function lsatHeaders(c: Cohort, p: Pct): string[] {
  const ct = COHORT_TOKENS[c];
  const out: string[] = [];
  for (const pt of pctTokens(p)) {
    out.push(`${ct}${pt}lsat`, `${ct}${pt}thpercentilelsat`, `${pt}thpercentilelsat${ct}`);
    if (c === "all") out.push(`${pt}thpercentilelsat`);
  }
  return out;
}

function gpaHeaders(c: Cohort, p: Pct): string[] {
  const ct = COHORT_TOKENS[c];
  const out: string[] = [];
  for (const pt of pctTokens(p)) {
    out.push(`${ct}${pt}gpa`, `${ct}${pt}thpercentileugpa`, `${pt}thpercentileugpa${ct}`);
    if (c === "all") out.push(`${pt}thpercentileugpa`);
  }
  return out;
}

type GreSection = "verbal" | "quant" | "analytical";
function greHeaders(c: Cohort, p: Pct, s: GreSection): string[] {
  const ct = COHORT_TOKENS[c];
  const long = s === "quant" ? "quantitative" : s;
  const out: string[] = [];
  for (const pt of pctTokens(p)) {
    out.push(`gre${ct}${pt}thpercentile${s}`, `${ct}${pt}${long}gre`);
    if (c === "all") out.push(`gre${s}${pt}thpercentile`);
  }
  return out;
}

function jdNextHeaders(c: Cohort, p: Pct): string[] {
  const ct = COHORT_TOKENS[c];
  return [`${ct}${p}thpercentilejdnext`];
}

// ── Output record types ─────────────────────────────────────────────────────

export type BasicsRecord = {
  schoolType: string | null;
  applicationDeadlineText: string | null;
  applicationFeeText: string | null;
  applicationFeeAmount: number | null;
  financialAidDeadlineText: string | null;
  term: string | null;
  beginningMonths: string | null;
  conferralMonths: string | null;
  creditHoursRequired: number | null;
};

export type AdmissionsStatsRecord = {
  cohort: Cohort;
  applications: number | null;
  offers: number | null;
  acceptanceRate: number | null;
  enrolleesFromPool: number | null;
  otherFirstYearEnrollees: number | null;
  firstYearEnrollment: number | null;
  gpa25: number | null;
  gpa50: number | null;
  gpa75: number | null;
  gpaExcluded: number | null;
  lsatEnrollees: number | null;
  lsat25: number | null;
  lsat50: number | null;
  lsat75: number | null;
  greEnrollees: number | null;
  greVerbal25: number | null;
  greVerbal50: number | null;
  greVerbal75: number | null;
  greQuant25: number | null;
  greQuant50: number | null;
  greQuant75: number | null;
  greWriting25: number | null;
  greWriting50: number | null;
  greWriting75: number | null;
  jdNextEnrollees: number | null;
  jdNext25: number | null;
  jdNext50: number | null;
  jdNext75: number | null;
};

export type EnrollmentRecord = {
  totalJd: number | null;
  jd1: number | null;
  jd2: number | null;
  jd3: number | null;
  jd4: number | null;
  jdDegreesAwarded: number | null;
};

export type ScholarshipRecord = {
  cohort: Cohort;
  totalStudents: number | null;
  receivingGrants: number | null;
  receivingGrantsPct: number | null;
  lessThanHalf: number | null;
  lessThanHalfPct: number | null;
  halfToFull: number | null;
  halfToFullPct: number | null;
  fullTuition: number | null;
  fullTuitionPct: number | null;
  moreThanFull: number | null;
  moreThanFullPct: number | null;
  grant25: number | null;
  grant50: number | null;
  grant75: number | null;
};

export type TuitionRecord = {
  track: "full_time" | "part_time" | "other";
  residency: "resident" | "nonresident" | "any";
  basis: "annual" | "per_credit";
  tuition: number | null;
  fees: number | null;
};

export type TuitionSectionRecord = {
  academicYear: string;
  tuition: TuitionRecord[];
  tuitionGuarantee: boolean | null;
  living: {
    component: "living_on_campus" | "living_off_campus" | "living_at_home" | "other";
    label: string;
    amount: number | null;
  }[];
  offersConditionalScholarships: boolean | null;
  conditional: {
    academicYear: string;
    studentsReceiving: number | null;
    reducedOrEliminated: number | null;
  }[];
};

export type AttritionRecord = {
  jdLevel: "jd1" | "jd2" | "jd3" | "jd4" | "upper_level";
  academic: number | null;
  other: number | null;
  academicPct: number | null;
  otherPct: number | null;
};

export type TransferRecord = {
  transfersIn: number | null;
  transfersOut: number | null;
  transferGpa25: number | null;
  transferGpa50: number | null;
  transferGpa75: number | null;
};

export type FacultyRecord = {
  fullTimeFaculty: number | null;
  nonFullTimeFaculty: number | null;
  totalFaculty: number | null;
  totalLibrarians: number | null;
  fullTimeMen: number | null;
  fullTimeWomen: number | null;
  fullTimeAnotherGender: number | null;
  fullTimeGenderNotReported: number | null;
  fullTimePeopleOfColor: number | null;
  nonFullTimeMen: number | null;
  nonFullTimeWomen: number | null;
  nonFullTimeAnotherGender: number | null;
  nonFullTimeGenderNotReported: number | null;
  nonFullTimePeopleOfColor: number | null;
};

export type CurricularRecord = {
  courseTitlesBeyondFirstYear: number | null;
  clinicPositionsAvailable: number | null;
  clinicPositionsFilled: number | null;
  fieldPlacementsFilled: number | null;
  simulationPositionsAvailable: number | null;
  simulationPositionsFilled: number | null;
  coCurricularOfferings: number | null;
};

export type SchoolRow<T> = { schoolName: string; record: T };

function eachSchool<T>(sheet: Sheet, map: (col: ColumnResolver, row: Cell[]) => T): SchoolRow<T>[] {
  const col = new ColumnResolver(sheet.headers);
  const nameIdx = col.find(SCHOOL_NAME);
  if (nameIdx < 0) throw new Error(`Sheet "${sheet.name}" has no school-name column`);
  const out: SchoolRow<T>[] = [];
  for (const row of sheet.rows) {
    const name = parseText(row[nameIdx]);
    if (!name) continue;
    out.push({ schoolName: name, record: map(col, row) });
  }
  return out;
}

// ── Section parsers ─────────────────────────────────────────────────────────

export function parseBasics(sheet: Sheet): SchoolRow<BasicsRecord>[] {
  return eachSchool(sheet, (c, r) => {
    const feeText = parseText(c.get(r, ["Application Fee", "AppFee"]));
    return {
      schoolType: parseText(c.get(r, ["Type of School", "SchoolType"])),
      applicationDeadlineText: parseText(c.get(r, ["Application Deadline", "AppDeadline"])),
      applicationFeeText: feeText,
      applicationFeeAmount: parseMoney(feeText),
      financialAidDeadlineText: parseText(c.get(r, ["Fin Aid Deadline", "FinancialAidDeadline"])),
      term: parseText(c.get(r, ["Term"])),
      beginningMonths: parseText(c.get(r, ["Months students begin", "BeginningMonth"])),
      conferralMonths: parseText(c.get(r, ["Months degrees conferred", "ConfersMonth"])),
      creditHoursRequired: parseInteger(
        c.get(r, ["# of Credit Hours for JD", "RequiredCreditHours"]),
      ),
    };
  });
}

type PoolCounts = Pick<
  AdmissionsStatsRecord,
  "applications" | "offers" | "acceptanceRate" | "enrolleesFromPool" | "otherFirstYearEnrollees"
>;

/** Applicant-pool counts, which the ABA reports for the whole class only. */
function poolCounts(c: ColumnResolver, r: Cell[], cohort: Cohort): PoolCounts {
  if (cohort !== "all") {
    return {
      applications: null,
      offers: null,
      acceptanceRate: null,
      enrolleesFromPool: null,
      otherFirstYearEnrollees: null,
    };
  }
  return {
    applications: parseInteger(
      c.get(r, ["Completed Apps", "CompletedApplications", "Applications"]),
    ),
    offers: parseInteger(c.get(r, ["Offer", "OffersAdmission", "Offers"])),
    acceptanceRate: parsePercent(c.get(r, ["Acceptence Rate", "AcceptanceRate"])),
    enrolleesFromPool: parseInteger(
      c.get(r, ["Enrollees from App pool", "EnrolleesFromApplicantPool", "Enrollees"]),
    ),
    otherFirstYearEnrollees: parseInteger(
      c.get(r, ["Other FY enrollees", "OtherFirstYearEnrolles", "OtherFirstYearEnrollees"]),
    ),
  };
}

function gpaExcludedHeaders(cohort: Cohort, ct: string): string[] {
  return cohort === "all"
    ? [
        "AllNumberExclfrGPA",
        "AllGPAExcl",
        "AllNumberNotInUGPA",
        "# not included in UGPA calculations ALL",
        "# not included in UGPA calculations",
      ]
    : [
        `${ct}NumberExclfrGPA`,
        `${ct}GPAExcl`,
        `${ct}NumberNotInUGPA`,
        `# not included in UGPA calculations ${ct}`,
      ];
}

function cohortStatsRecord(
  c: ColumnResolver,
  r: Cell[],
  cohort: Cohort,
  firstYearEnrollment: number | null,
): AdmissionsStatsRecord {
  const ct = COHORT_TOKENS[cohort];
  const lsat = PCTS.map((p) => nonZero(parseInteger(c.get(r, lsatHeaders(cohort, p)))));
  const gpa = PCTS.map((p) => nonZero(parseDecimal(c.get(r, gpaHeaders(cohort, p)))));
  const gv = PCTS.map((p) => nonZero(parseInteger(c.get(r, greHeaders(cohort, p, "verbal")))));
  const gq = PCTS.map((p) => nonZero(parseInteger(c.get(r, greHeaders(cohort, p, "quant")))));
  const gw = PCTS.map((p) => nonZero(parseDecimal(c.get(r, greHeaders(cohort, p, "analytical")))));
  const jn = PCTS.map((p) => nonZero(parseInteger(c.get(r, jdNextHeaders(cohort, p)))));
  const greEnrolleeHeaders =
    cohort === "all" ? ["GRETotalEnrollees", "GREEnrolled"] : [`GRE${ct}Enrollees`];
  return {
    cohort,
    ...poolCounts(c, r, cohort),
    firstYearEnrollment,
    gpa25: gpa[0]!,
    gpa50: gpa[1]!,
    gpa75: gpa[2]!,
    gpaExcluded: parseInteger(c.get(r, gpaExcludedHeaders(cohort, ct))),
    lsatEnrollees: parseInteger(
      c.get(r, cohort === "all" ? ["LSATTotalEnrollees"] : [`LSAT${ct}Enrollees`]),
    ),
    lsat25: lsat[0]!,
    lsat50: lsat[1]!,
    lsat75: lsat[2]!,
    greEnrollees: parseInteger(c.get(r, greEnrolleeHeaders)),
    greVerbal25: gv[0]!,
    greVerbal50: gv[1]!,
    greVerbal75: gv[2]!,
    greQuant25: gq[0]!,
    greQuant50: gq[1]!,
    greQuant75: gq[2]!,
    greWriting25: gw[0]!,
    greWriting50: gw[1]!,
    greWriting75: gw[2]!,
    jdNextEnrollees: parseInteger(
      c.get(r, cohort === "all" ? ["JDNEXTTotalEnrollees"] : [`JDNEXT${ct}Enrollees`]),
    ),
    jdNext25: jn[0]!,
    jdNext50: jn[1]!,
    jdNext75: jn[2]!,
  };
}

export function parseFirstYearClass(sheet: Sheet): SchoolRow<AdmissionsStatsRecord[]>[] {
  return eachSchool(sheet, (c, r) => {
    const cohorts: Cohort[] = ["all", "full_time", "part_time"];
    const firstYear: Record<Cohort, number | null> = {
      all: parseInteger(
        c.get(r, ["Total FY class", "Total FY class ALL", "TotalFYClassAll", "TotalEnrollees"]),
      ),
      full_time: parseInteger(c.get(r, ["Total FY class FT", "TotalFYClassFT", "FTEnrollees"])),
      part_time: parseInteger(c.get(r, ["Total FY class PT", "TotalFYClassPT", "PTEnrollees"])),
    };
    const records: AdmissionsStatsRecord[] = [];
    for (const cohort of cohorts) {
      // A part-time (or full-time) row exists only if that cohort actually enrolled students;
      // otherwise percentiles reported as 0 would masquerade as data.
      if (cohort !== "all" && !(firstYear[cohort] && firstYear[cohort]! > 0)) continue;
      records.push(cohortStatsRecord(c, r, cohort, firstYear[cohort]));
    }
    return records;
  });
}

export function parseEnrollment(sheet: Sheet): SchoolRow<EnrollmentRecord>[] {
  return eachSchool(sheet, (c, r) => ({
    totalJd: parseInteger(c.get(r, ["Total Grand Total", "TotalGrandTotal"])),
    jd1: parseInteger(c.get(r, ["Total 1L Total", "TotalJD1Total"])),
    jd2: parseInteger(c.get(r, ["Total 2L Total", "TotalJD2Total"])),
    jd3: parseInteger(c.get(r, ["Total 3L Total", "TotalJD3Total"])),
    jd4: parseInteger(c.get(r, ["TotalJD4Total"])),
    jdDegreesAwarded: parseInteger(c.get(r, ["Total Degrees Awarded"])),
  }));
}

export function parseGrants(sheet: Sheet): SchoolRow<ScholarshipRecord[]>[] {
  return eachSchool(sheet, (c, r) => {
    const out: ScholarshipRecord[] = [];
    const spec: { cohort: Cohort; tok: string; grant: string | null }[] = [
      { cohort: "all", tok: "total", grant: null },
      { cohort: "full_time", tok: "FT", grant: "FT" },
      { cohort: "part_time", tok: "PT", grant: "PT" },
    ];
    for (const { cohort, tok, grant } of spec) {
      const n = (legacy: string, current: string) => parseInteger(c.get(r, [legacy, current]));
      const p = (current: string) => parsePercent(c.get(r, [current]));
      const t = tok;
      const totalStudents = parseInteger(
        c.get(
          r,
          cohort === "all"
            ? ["Total # total  students #", "Total Number # of Students Total #"]
            : [`Total # of students ${t} #`, `Total Number # of Students ${t} #`],
        ),
      );
      if (cohort !== "all" && !(totalStudents && totalStudents > 0)) continue;
      out.push({
        cohort,
        totalStudents,
        receivingGrants: n(
          `Total  # receiving grants ${t} #`,
          `Total Number # of Recieving Grants ${t} #`,
        ),
        receivingGrantsPct: p(`Total Percentage # of Recieving Grants ${t} %`),
        lessThanHalf: n(`Less than half tuition ${t} #`, `Less than half tuition ${t} Number #`),
        lessThanHalfPct: p(`Less than half tuition ${t} Percentage %`),
        halfToFull: n(`Half to full tuition ${t} #`, `Half to full tuition ${t} Number #`),
        halfToFullPct: p(`Half to full tuition ${t} Percentage %`),
        fullTuition: n(`Full tuition ${t} #`, `Full tuition ${t} Number #`),
        fullTuitionPct: p(`Full tuition ${t} Percentage %`),
        moreThanFull: n(`More than full tuition ${t} #`, `More than full tuition ${t} Number #`),
        moreThanFullPct: p(`More than full tuition ${t} Percentage %`),
        grant25: grant
          ? nonZero(parseMoney(c.get(r, [`${grant} 25th percentile grant amount`])))
          : null,
        grant50: grant
          ? nonZero(parseMoney(c.get(r, [`${grant} 50th percentile grant amount`])))
          : null,
        grant75: grant
          ? nonZero(parseMoney(c.get(r, [`${grant} 75th percentile grant amount`])))
          : null,
      });
    }
    return out;
  });
}

/** "16-17" / "22_23" → "2016-2017". */
function academicYearFromShort(a: string, b: string): string {
  return `20${a}-20${b}`;
}

export function parseTuition(sheet: Sheet, reportYear: number): SchoolRow<TuitionSectionRecord>[] {
  const academicYear = `${reportYear}-${reportYear + 1}`;
  // Conditional-scholarship columns carry their academic year in the header.
  const condCols: { year: string; entering: number; reduced: number }[] = [];
  const byYear = new Map<string, { entering?: number; reduced?: number }>();
  sheet.headers.forEach((h, i) => {
    const k = h.toLowerCase().replace(/[^a-z0-9_-]/g, "");
    let m =
      /^(\d{2})-(\d{2})enteringscholarships$/.exec(k) ??
      /^enteringscholarships_(\d{2})_(\d{2})$/.exec(k);
    if (m) {
      const y = academicYearFromShort(m[1]!, m[2]!);
      byYear.set(y, { ...byYear.get(y), entering: i });
      return;
    }
    m =
      /^(\d{2})-(\d{2})reducedeliminatedscholarships$/.exec(k) ??
      /^reducedscholarships_(\d{2})_(\d{2})$/.exec(k);
    if (m) {
      const y = academicYearFromShort(m[1]!, m[2]!);
      byYear.set(y, { ...byYear.get(y), reduced: i });
    }
  });
  for (const [year, v] of byYear) {
    if (v.entering !== undefined && v.reduced !== undefined)
      condCols.push({ year, entering: v.entering, reduced: v.reduced });
  }

  return eachSchool(sheet, (c, r) => {
    const t = (cands: string[]) => nonZero(parseMoney(c.get(r, cands)));
    const f = (cands: string[]) => parseMoney(c.get(r, cands));
    const tuition: TuitionRecord[] = [
      {
        track: "full_time",
        residency: "resident",
        basis: "annual",
        tuition: t([
          "Full Time Resident",
          "Full Time Resident Semester",
          "FT_Resident_Semester",
          "FT_Resident_Annual",
        ]),
        fees: f(["FTRS Fees", "FTRS Annual Fees"]),
      },
      {
        track: "full_time",
        residency: "nonresident",
        basis: "annual",
        tuition: t([
          "Full Time Non resident",
          "Full Time Non resident Semester",
          "FT_NonResident_Semester",
          "FT_NonResident_Annual",
        ]),
        fees: f(["FTNRS Fees", "FTNRS Annual Fees"]),
      },
      {
        track: "part_time",
        residency: "resident",
        basis: "annual",
        tuition: t([
          "Part Time Resident",
          "Part Time Resident Semester",
          "PT_Resident_Semester",
          "PT_Resident_Annual",
        ]),
        fees: f(["PTRS Fees", "PTRS Annual Fees"]),
      },
      {
        track: "part_time",
        residency: "nonresident",
        basis: "annual",
        tuition: t([
          "Part Time Non resident",
          "Part Time Non resident Semester",
          "PT_NonResident_Semester",
          "PT_NonResident_Annual",
        ]),
        fees: f(["PTNRS Fees", "PTNRS Annual Fees"]),
      },
      {
        track: "full_time",
        residency: "resident",
        basis: "per_credit",
        tuition: t(["Full Time Resident Credit", "FT_Resident_Credit"]),
        fees: f(["FTRSPerCredit Fees", "FTRSPerCredit Annual Fees", "FTRS_PerCredit_AnnualFees"]),
      },
      {
        track: "full_time",
        residency: "nonresident",
        basis: "per_credit",
        tuition: t(["Full Time Non resident Credit", "FT_NonResident_Credit"]),
        // The ABA's 2023+ files label this column "FTRS_PerCredit_AnnualFees1".
        fees: f([
          "FTNRSPerCredit Fees",
          "FTNRSPerCredit Annual Fees",
          "FTRS_PerCredit_AnnualFees1",
        ]),
      },
      {
        track: "part_time",
        residency: "resident",
        basis: "per_credit",
        tuition: t(["Part Time Resident Credit", "PT_Resident_Credit"]),
        fees: f(["PTRSPerCredit Fees", "PTRSPerCredit Annual Fees", "PTRS_PerCredit_AnnualFees"]),
      },
      {
        track: "part_time",
        residency: "nonresident",
        basis: "per_credit",
        tuition: t(["Part Time Non resident Credit", "PT_NonResident_Credit"]),
        fees: f([
          "PTNRSPerCredit Fees",
          "PTNRSPerCredit Annual Fees",
          "PTNRS_PerCredit_AnnualFees",
        ]),
      },
      {
        track: "other",
        residency: "any",
        basis: "annual",
        tuition: t(["Other Semester", "Others_Semesters", "Others_Annual"]),
        fees: f([
          "Other Semester Fees",
          "Other Semester Annual Fees",
          "Others_Semesters_AnnualFees",
          "Others_Annual_AnnualFees",
        ]),
      },
      {
        track: "other",
        residency: "any",
        basis: "per_credit",
        tuition: t(["Other Credit", "Others_Credit"]),
        fees: f([
          "Other Per Credit Fees",
          "Other Per Credit Annual Fees",
          "Others_PerCredit_AnnualFees",
        ]),
      },
    ].filter((x): x is TuitionRecord => x.tuition !== null) as TuitionRecord[];

    const living: TuitionSectionRecord["living"] = [
      {
        component: "living_on_campus",
        label: "Living on campus",
        amount: nonZero(parseMoney(c.get(r, ["Living On Campus"]))),
      },
      {
        component: "living_off_campus",
        label: "Living off campus",
        amount: nonZero(parseMoney(c.get(r, ["Living Off Campus"]))),
      },
      {
        component: "living_at_home",
        label: "Living at home",
        amount: nonZero(parseMoney(c.get(r, ["Living At Home"]))),
      },
      {
        component: "other",
        label: "Living on a military base",
        amount: nonZero(parseMoney(c.get(r, ["Living_At_Military"]))),
      },
    ];

    return {
      academicYear,
      tuition,
      tuitionGuarantee: parseYesNo(c.get(r, ["Tuition Guarantee Program"])),
      living: living.filter((l) => l.amount !== null),
      offersConditionalScholarships: parseYesNo(c.get(r, ["OfferScholorships"])),
      conditional: condCols.map(({ year, entering, reduced }) => ({
        academicYear: year,
        studentsReceiving: parseInteger(r[entering]),
        reducedOrEliminated: parseInteger(r[reduced]),
      })),
    };
  });
}

export function parseAttrition(sheet: Sheet): SchoolRow<AttritionRecord[]>[] {
  return eachSchool(sheet, (c, r) => {
    const out: AttritionRecord[] = [];
    for (const lvl of [1, 2, 3, 4] as const) {
      const academic = parseInteger(
        c.get(r, [`AcadAttrition_TotalJD${lvl}Total`, `AcademicAttrition_TotalJD${lvl}Total`]),
      );
      const other = parseInteger(c.get(r, [`OtherAttrition_TotalJD${lvl}Total`]));
      if (academic === null && other === null) continue;
      out.push({
        jdLevel: `jd${lvl}` as AttritionRecord["jdLevel"],
        academic,
        other,
        academicPct:
          lvl === 1
            ? parsePercent(
                c.get(r, [
                  "AcadAttrition_TotalJD1Percentage",
                  "AcademicAttrition_TotalJD1Percentage",
                ]),
              )
            : null,
        otherPct: lvl === 1 ? parsePercent(c.get(r, ["OtherAttrition_TotalJD1Percentage"])) : null,
      });
    }
    const ulAcad = parsePercent(
      c.get(r, ["AcadAttrition_TotalULPercentage", "AcademicAttrition_TotalULPercentage"]),
    );
    const ulOther = parsePercent(c.get(r, ["OtherAttrition_TotalULPercentage"]));
    if (ulAcad !== null || ulOther !== null) {
      out.push({
        jdLevel: "upper_level",
        academic: null,
        other: null,
        academicPct: ulAcad,
        otherPct: ulOther,
      });
    }
    return out;
  });
}

export function parseTransfers(sheet: Sheet): SchoolRow<TransferRecord>[] {
  return eachSchool(sheet, (c, r) => ({
    transfersOut: parseInteger(c.get(r, ["1L Transfers Out", "JD1 Transfers Out"])),
    transfersIn: parseInteger(c.get(r, ["Transfers In", "Transfer In", "TransferIn"])),
    // GPA percentiles are only reported when a school admits 12+ transfers; 0 means not reported.
    transferGpa75: nonZero(
      parseDecimal(
        c.get(r, ["75th percentile 1L GPA (12 or more transfers in)", "75th Percentile JD1 GPA"]),
      ),
    ),
    transferGpa50: nonZero(
      parseDecimal(
        c.get(r, [
          "50th percentile 1L GPA (12 or more transfers in)",
          "50th Percentile JD1 GPA",
          "GPA50thPercentile",
        ]),
      ),
    ),
    transferGpa25: nonZero(
      parseDecimal(
        c.get(r, [
          "25th percentile 1L GPA (12 or more transfers in)",
          "25th Percentile JD1 GPA",
          "GPA25thPercentile",
        ]),
      ),
    ),
  }));
}

export function parseFaculty(sheet: Sheet): SchoolRow<FacultyRecord>[] {
  // "Other" gender in 2017-2022 files is not the same category as the later "another gender
  // identity" (AGI) and "prefer not to report" (PNR), so only the explicit AGI/PNR headers map.
  const n = (c: ColumnResolver, r: Cell[], cands: string[]) => parseInteger(c.get(r, cands));
  return eachSchool(sheet, (c, r) => ({
    fullTimeFaculty: n(c, r, ["Total FT", "FTTotal"]),
    nonFullTimeFaculty: n(c, r, ["Total NonFT", "NONFTTotal"]),
    totalFaculty: n(c, r, ["Total", "TotalFaculties"]),
    totalLibrarians: n(c, r, ["TotalLibrarians"]),
    fullTimeMen: n(c, r, ["FTMale", "FT Male"]),
    fullTimeWomen: n(c, r, ["FTFemale", "FT Female"]),
    fullTimeAnotherGender: n(c, r, ["FTAGI"]),
    fullTimeGenderNotReported: n(c, r, ["FTPNR"]),
    fullTimePeopleOfColor: n(c, r, ["FTPOC", "FT People of Color", "FT Minority"]),
    nonFullTimeMen: n(c, r, ["NONFTMale", "NONFT Male"]),
    nonFullTimeWomen: n(c, r, ["NONFTFemale", "NonFT Female"]),
    nonFullTimeAnotherGender: n(c, r, ["NONFTAGI"]),
    nonFullTimeGenderNotReported: n(c, r, ["NONFTPNR"]),
    nonFullTimePeopleOfColor: n(c, r, ["NONFTPOC", "NonFT People of Color", "NonFT Minority"]),
  }));
}

// ── Enrollment by race/ethnicity and gender ─────────────────────────────────

export type DemographicsGroupKey =
  | "hispanic"
  | "american_indian"
  | "asian"
  | "black"
  | "native_hawaiian"
  | "multiracial"
  | "people_of_color"
  | "white"
  | "nonresident"
  | "unknown"
  | "total";

export type DemographicsRecord = {
  group: DemographicsGroupKey;
  total: number | null;
  men: number | null;
  women: number | null;
  anotherGender: number | null;
  genderNotReported: number | null;
  jd1: number | null;
  jdDegreesAwarded: number | null;
};

/** First report year whose "JD Enrollment and Ethnicity" layout this parser reads. */
export const DEMOGRAPHICS_MIN_YEAR = 2021;

/** Header prefixes the ABA has used for each group (2021+ layouts), and degree-column labels. */
const DEMOGRAPHIC_PREFIXES: {
  group: DemographicsGroupKey;
  prefixes: string[];
  degrees: string[];
}[] = [
  { group: "hispanic", prefixes: ["Hisp", "OtherHisp"], degrees: ["Hispanic JD Degrees Awd"] },
  {
    group: "american_indian",
    prefixes: ["AmericanIndian"],
    degrees: ["Amer Indian JD Degrees Awd"],
  },
  { group: "asian", prefixes: ["Asian"], degrees: ["Asian JD Degrees Awd"] },
  { group: "black", prefixes: ["Black"], degrees: ["Black or African American JD Degrees Awd"] },
  {
    group: "native_hawaiian",
    prefixes: ["Native"],
    degrees: ["Native Hawaiian Pacific Islander JD Degrees Awd"],
  },
  {
    group: "multiracial",
    prefixes: ["Multiracial", "Race"],
    degrees: ["Multiracial JD Degrees Awd", "Two or More Races JD Degrees Awd"],
  },
  {
    group: "people_of_color",
    prefixes: ["SubTotal"],
    degrees: ["Total People of Color JD Degrees Awd", "Minority Degrees Awd"],
  },
  { group: "white", prefixes: ["White"], degrees: ["White JD Degrees Awd"] },
  { group: "nonresident", prefixes: ["NR"], degrees: ["Nonresident Alien JD Degrees Awd"] },
  {
    group: "unknown",
    prefixes: ["Unknown", "UnknownRace"],
    degrees: ["Race and Ethnicity Unknown JD Degrees Awd", "Race Unk JD Degrees Awd"],
  },
  { group: "total", prefixes: ["Total"], degrees: ["Total Degrees Awarded"] },
];

const JD_LEVELS = ["JD1", "JD2", "JD3", "JD4"] as const;

/**
 * Sum of the ABA's printed per-level counts. Null when no level is printed, so a missing value
 * never becomes 0. (The ABA prints gender only per J.D. level, not as a school total.)
 */
function sumLevels(
  c: ColumnResolver,
  r: Cell[],
  prefixes: string[],
  gender: string,
): number | null {
  let sum: number | null = null;
  for (const lvl of JD_LEVELS) {
    const v = parseInteger(
      c.get(
        r,
        prefixes.map((p) => `${p}${gender}${lvl}`),
      ),
    );
    if (v !== null) sum = (sum ?? 0) + v;
  }
  return sum;
}

export function parseDemographics(sheet: Sheet): SchoolRow<DemographicsRecord[]>[] {
  return eachSchool(sheet, (c, r) => {
    const out: DemographicsRecord[] = [];
    for (const { group, prefixes, degrees } of DEMOGRAPHIC_PREFIXES) {
      const grand = prefixes.map((p) => `${p}GrandTotal`);
      if (!c.has(grand)) continue; // group not in this year's layout
      out.push({
        group,
        total: parseInteger(c.get(r, grand)),
        men: sumLevels(c, r, prefixes, "Men"),
        women: sumLevels(c, r, prefixes, "Women"),
        anotherGender: sumLevels(c, r, prefixes, "AGI"),
        genderNotReported: sumLevels(c, r, prefixes, "PNR"),
        jd1: parseInteger(
          c.get(
            r,
            prefixes.map((p) => `${p}JD1Total`),
          ),
        ),
        jdDegreesAwarded: parseInteger(c.get(r, degrees)),
      });
    }
    return out;
  });
}

// ── Schema guard ────────────────────────────────────────────────────────────

/**
 * Headers that must be present for a section to be imported. If the ABA renames or drops one,
 * the section is skipped with a `schema_changed` error and the published data stays as it was,
 * instead of importing a year in which core fields silently became "Not reported".
 */
const REQUIRED_HEADERS: Record<SectionKey | "demographics", { field: string; any: string[] }[]> = {
  basics: [
    { field: "application deadline", any: ["Application Deadline", "AppDeadline"] },
    { field: "application fee", any: ["Application Fee", "AppFee"] },
  ],
  firstYear: [
    {
      field: "completed applications",
      any: ["Completed Apps", "CompletedApplications", "Applications"],
    },
    { field: "offers", any: ["Offer", "OffersAdmission", "Offers"] },
    { field: "median LSAT", any: lsatHeaders("all", 50) },
    { field: "median GPA", any: gpaHeaders("all", 50) },
    {
      field: "first-year class",
      any: ["Total FY class", "Total FY class ALL", "TotalFYClassAll", "TotalEnrollees"],
    },
  ],
  // 2017 prints only the course-title count and 2023-2024 only co-curricular offerings, so either
  // one satisfies the guard.
  curricular: [
    {
      field: "course titles or co-curricular offerings",
      any: [
        "Number of Course Titles Beyond First Year",
        "NumberOfCourseTitles",
        "CourseTitlesBeyondFY",
        "CocurricularCount",
        "CoCurricularOfferings",
      ],
    },
  ],
  faculty: [
    { field: "full-time faculty", any: ["Total FT", "FTTotal"] },
    { field: "total faculty", any: ["Total", "TotalFaculties"] },
  ],
  enrollment: [{ field: "total J.D. enrollment", any: ["Total Grand Total", "TotalGrandTotal"] }],
  demographics: [
    { field: "total J.D. enrollment", any: ["TotalGrandTotal"] },
    { field: "people of color subtotal", any: ["SubTotalGrandTotal"] },
    { field: "1L men", any: ["TotalMenJD1"] },
  ],
  grants: [
    {
      field: "total students",
      any: ["Total # total  students #", "Total Number # of Students Total #"],
    },
  ],
  tuition: [
    {
      field: "full-time resident tuition",
      any: [
        "Full Time Resident",
        "Full Time Resident Semester",
        "FT_Resident_Semester",
        "FT_Resident_Annual",
      ],
    },
  ],
  attrition: [
    {
      field: "1L academic attrition",
      any: ["AcadAttrition_TotalJD1Total", "AcademicAttrition_TotalJD1Total"],
    },
  ],
  transfers: [{ field: "transfers in", any: ["Transfers In", "Transfer In", "TransferIn"] }],
};

/** Names of required fields whose header is missing from the sheet (empty when it is fine). */
export function missingRequiredHeaders(key: SectionKey | "demographics", sheet: Sheet): string[] {
  const c = new ColumnResolver(sheet.headers);
  const missing = REQUIRED_HEADERS[key].filter((h) => !c.has(h.any)).map((h) => h.field);
  if (c.find(SCHOOL_NAME) < 0) missing.unshift("school name");
  return missing;
}

export function parseCurricular(sheet: Sheet): SchoolRow<CurricularRecord>[] {
  return eachSchool(sheet, (c, r) => ({
    courseTitlesBeyondFirstYear: parseInteger(
      c.get(r, [
        "Number of Course Titles Beyond First Year",
        "NumberOfCourseTitles",
        "CourseTitlesBeyondFY",
      ]),
    ),
    // Clinic/simulation seat semantics differ across older layouts; only the explicit
    // 2025+ "Available"/"Filled" columns are mapped.
    clinicPositionsAvailable: parseInteger(c.get(r, ["LawClinicsAvailable"])),
    clinicPositionsFilled: parseInteger(c.get(r, ["LawClinicsFilled"])),
    fieldPlacementsFilled: parseInteger(c.get(r, ["FieldPlacementsFilled"])),
    simulationPositionsAvailable: parseInteger(c.get(r, ["SimulationCoursesAvailable"])),
    simulationPositionsFilled: parseInteger(c.get(r, ["SimulationCoursesFilled"])),
    coCurricularOfferings: parseInteger(c.get(r, ["CocurricularCount", "CoCurricularOfferings"])),
  }));
}
