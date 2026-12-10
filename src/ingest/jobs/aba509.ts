import { eq, isNotNull } from "drizzle-orm";
import {
  aba509Basics,
  admissionsStatistics,
  attritionStatistics,
  conditionalScholarshipStatistics,
  costOfAttendanceComponents,
  curricularStatistics,
  enrollmentDemographics,
  enrollmentStatistics,
  facultyStatistics,
  lawSchools,
  scholarshipStatistics,
  transferStatistics,
  tuitionCosts,
} from "@/db/schema";
import {
  fetch509Compilation,
  fetch509SectionList,
  fetchSchoolList,
  compilation509Url,
} from "../aba/api";
import {
  parseAttrition,
  parseBasics,
  DEMOGRAPHICS_MIN_YEAR,
  missingRequiredHeaders,
  parseCurricular,
  parseDemographics,
  parseEnrollment,
  parseFaculty,
  parseFirstYearClass,
  parseGrants,
  parseTransfers,
  parseTuition,
  PARSER_VERSION_509,
  SECTION_NAMES,
  SUPPORTED_509_YEARS,
  type SectionKey,
} from "../aba/parse509";
import { readWorkbook, type Sheet } from "../aba/workbook";
import { SOURCES } from "../sources";
import type { PgColumn } from "drizzle-orm/pg-core";
import {
  applyRecord,
  ensureDataSource,
  fetchFailureToError,
  flush,
  preload,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";
import {
  checkRange,
  checkSum,
  gpaChecks,
  lsatChecks,
  nonNegative,
  percentCheck,
  checkOrderedPercentiles,
  type CheckResult,
} from "../validate";
import { latestYearWithSchools } from "./schools";

export type Aba509Options = { years: number[]; school?: string };

/** Join key between compilation rows and the ABA school list (case/punctuation-insensitive). */
export function disclosureKey(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Hand-checked spellings used by a compilation file that differ from the ABA school list of the
 * same year (the 2023 employment compilation prints its own short names; 2017-2022 509 and bar
 * files print UC Law SF under its new name; 2023+ files print Mississippi College as "Mississippi
 * Christian University", checked against its own 2025 509 PDF: 401 J.D. students, 271 White). Each entry maps the
 * compilation spelling to the school-list spelling. Only exact, unambiguous pairs are listed;
 * "ATLANTA'S JOHN MARSHALL LAW SCHOOL - SAVANNAH" has no school-list entry and stays unresolved.
 */
export const COMPILATION_NAME_ALIASES: Record<string, string> = {
  "ARKANSAS, FAYETTEVILLE, UNIVERSITY OF": "ARKANSAS, UNIVERSITY OF",
  "ARKANSAS, LITTLE ROCK, UNIVERSITY OF": "ARKANSAS AT LITTLE ROCK, UNIVERSITY OF",
  "CAPITAL UNIVERSITY": "CAPITAL UNIVERSITY LAW SCHOOL",
  "CARDOZO SCHOOL OF LAW": "CARDOZO, YESHIVA UNIVERSITY",
  "CHICAGO-KENT COLLEGE OF LAW-IIT": "CHICAGO-KENT, ILLINOIS INSTITUTE OF TECHNOLOGY",
  "CITY UNIVERSITY OF NEW YORK": "CITY UNIVERSITY OF NEW YORK, UNIVERSITY OF",
  "DISTRICT OF COLUMBIA": "DISTRICT OF COLUMBIA, UNIVERSITY OF",
  "LEWIS AND CLARK COLLEGE": "LEWIS & CLARK LAW SCHOOL",
  "LINCOLN MEMORIAL": "LINCOLN MEMORIAL UNIVERSITY",
  "MCGEORGE SCHOOL OF LAW": "PACIFIC, UNIVERSITY OF THE",
  "MISSISSIPPI CHRISTIAN UNIVERSITY": "MISSISSIPPI COLLEGE",
  "MITCHELL|HAMLINE": "MITCHELL/HAMLINE SCHOOL OF LAW",
  "PENNSYLVANIA STATE - DICKINSON LAW": "PENN STATE DICKINSON LAW",
  "PENNSYLVANIA STATE - PENN STATE LAW": "PENN STATE UNIVERSITY",
  "PONTIFICAL CATHOLIC UNIVERSITY OF P.R.": "PONTIFICAL CATHOLIC UNIVERSITY OF PUERTO RICO",
  "SOUTHERN ILLINOIS UNIVERSITY-CARBONDALE": "SOUTHERN ILLINOIS UNIVERSITY",
  "ST. THOMAS UNIVERSITY (FLORIDA)": "ST. THOMAS UNIVERSITY (MIAMI)",
  "ST. THOMAS, UNIVERSITY OF (MINNESOTA)": "ST. THOMAS, (MINNEAPOLIS) UNIVERSITY OF",
  "TEXAS AT AUSTIN, UNIVERSITY OF": "TEXAS, UNIVERSITY OF",
  "THOMAS M. COOLEY LAW SCHOOL": "COOLEY LAW SCHOOL",
  "UNIVERSITY OF BUFFALO-SUNY": "BUFFALO, UNIVERSITY AT",
  "UNIVERSITY OF CALIFORNIA COLLEGE OF THE LAW, SAN FRANCISCO":
    "CALIFORNIA-SAN FRANCISCO, UNIVERSITY OF",
  "UNIVERSITY OF ILLINOIS CHICAGO SCHOOL OF LAW": "ILLINOIS-CHICAGO, UNIVERSITY OF",
  "UNIVERSITY OF MASSACHUSETTS DARTMOUTH": "MASSACHUSETTS/DARTMOUTH, UNIVERSITY OF",
  "UNIVERSITY OF NEVADA - LAS VEGAS": "NEVADA-LAS VEGAS, UNIVERSITY OF",
  "UNT DALLAS COLLEGE OF LAW": "NORTH TEXAS AT DALLAS, UNIVERSITY OF",
  "WASHINGTON UNIVERSITY": "WASHINGTON UNIVERSITY (ST. LOUIS)",
  "WESTERN STATE COLLEGE OF LAW": "WESTERN STATE, WESTCLIFF UNIVERSITY",
  "WIDENER UNIVERSITY-DELAWARE": "WIDENER UNIVERSITY DELAWARE LAW SCHOOL",
  "WIDENER-COMMONWEALTH": "WIDENER UNIVERSITY COMMONWEALTH LAW SCHOOL",
  "WILLIAM AND MARY LAW SCHOOL": "WILLIAM & MARY",
};

/** `disclosureKey` without the word "THE", for compilations that drop it. */
export function looseDisclosureKey(name: string): string {
  return disclosureKey(name.replace(/\bTHE\b/gi, " "));
}

/** Map compilation school names to law_schools ids via that year's ABA school list. */
export async function schoolResolver(
  ctx: RunContext,
  kind: "509" | "employment" | "bar",
  year: number,
  filter?: string,
) {
  const { schools } = await fetchSchoolList(kind, year);
  const codeByName = new Map(schools.map((s) => [disclosureKey(s.schoolName), s.schoolCode]));
  // Some compilations print names without "THE" ("AKRON, UNIVERSITY OF" in the 2023 employment
  // file against "AKRON, THE UNIVERSITY OF" in the school list). That spelling is used only
  // when it identifies exactly one school.
  const codeByLooseName = new Map<string, number | null>();
  for (const s of schools) {
    const k = looseDisclosureKey(s.schoolName);
    codeByLooseName.set(k, codeByLooseName.has(k) ? null : s.schoolCode);
  }
  const rows = await ctx.db
    .select({
      id: lawSchools.id,
      code: lawSchools.abaSchoolCode,
      slug: lawSchools.slug,
      name: lawSchools.name,
    })
    .from(lawSchools)
    .where(isNotNull(lawSchools.abaSchoolCode));
  const byCode = new Map(rows.map((r) => [r.code!, r]));
  const f = filter?.toLowerCase();
  let notInDirectory = 0;
  const unknown = new Set<string>();
  return {
    listSize: schools.length,
    resolve(schoolName: string): { id: string; code: number } | null {
      const alias = COMPILATION_NAME_ALIASES[schoolName.trim().toUpperCase()];
      const code =
        codeByName.get(disclosureKey(schoolName)) ??
        (alias ? codeByName.get(disclosureKey(alias)) : undefined) ??
        codeByLooseName.get(looseDisclosureKey(schoolName)) ??
        undefined;
      if (code === undefined) {
        if (!/^z-?sample/i.test(schoolName)) unknown.add(schoolName);
        return null;
      }
      const row = byCode.get(code);
      if (!row) {
        notInDirectory++;
        return null;
      }
      if (f && !(String(code) === f || row.slug.includes(f) || row.name.toLowerCase().includes(f)))
        return null;
      return { id: row.id, code };
    },
    stats: () => ({ notInDirectory, unknownNames: [...unknown] }),
  };
}

const PARSERS: Record<SectionKey, true> = {
  basics: true,
  firstYear: true,
  curricular: true,
  faculty: true,
  enrollment: true,
  grants: true,
  tuition: true,
  attrition: true,
  transfers: true,
};

/** The years asked for, or the latest year with a published 509 school list (null if none). */
async function yearsToImport(ctx: RunContext, requested: number[]): Promise<number[] | null> {
  if (requested.length > 0) return requested;
  const latest = await latestYearWithSchools("509", new Date().getFullYear());
  if (!latest) {
    await recordError(ctx, {
      stage: "fetch",
      code: "no_school_list",
      message: "No ABA 509 school list available",
    });
    return null;
  }
  return [latest.year];
}

/** Fetch, check and import one section of one year's 509 compilation. */
async function importYearSection(
  ctx: RunContext,
  section: {
    src: string;
    year: number;
    key: SectionKey;
    sections: string[];
    resolver: Resolver;
  },
  yearSummary: Record<string, number>,
) {
  const { src, year, key, sections, resolver } = section;
  const sectionName = SECTION_NAMES[key];
  if (!sections.includes(sectionName)) {
    await recordError(ctx, {
      stage: "fetch",
      code: "section_missing",
      message: `Section "${sectionName}" not offered for ${year}`,
    });
    return;
  }
  const res = await fetch509Compilation(year, sectionName);
  if (!res.ok) {
    await recordError(ctx, fetchFailureToError(res));
    return;
  }
  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: src,
    fetched: res,
    title: `ABA Standard 509 compilation — ${sectionName} (${year})`,
    effectiveYear: year,
    parserVersion: PARSER_VERSION_509,
  });
  let sheets: Sheet[];
  try {
    sheets = await readWorkbook(res.body);
  } catch (err) {
    await recordError(ctx, {
      stage: "parse",
      code: "xlsx",
      message: String(err),
      sourceUrl: compilation509Url(year, sectionName),
    });
    return;
  }
  const missing = missingRequiredHeaders(key, sheets[0]!);
  if (missing.length) {
    // Fail safely: a renamed or dropped column must not turn published values into gaps.
    await recordError(ctx, {
      stage: "parse",
      code: "schema_changed",
      message: `509 ${year} "${sectionName}" is missing expected columns: ${missing.join(", ")}. Section not imported; published data unchanged.`,
      sourceUrl: compilation509Url(year, sectionName),
      details: { year, section: key, missing, headers: sheets[0]!.headers.slice(0, 400) },
    });
    yearSummary[`${key}SchemaChanged`] = 1;
    return;
  }
  try {
    await preloadSection(ctx, key, year);
    yearSummary[key] = await importSection(ctx, key, sheets[0]!, year, snapshotId, resolver);
    await flush(ctx);
    if (key === "enrollment") {
      const n = await importDemographics(ctx, sheets[0]!, year, snapshotId, resolver);
      if (n !== null) yearSummary.demographics = n;
      await flush(ctx);
    }
  } catch (err) {
    await recordError(ctx, {
      stage: "parse",
      code: `section_${key}`,
      message: err instanceof Error ? err.message : String(err),
      sourceUrl: compilation509Url(year, sectionName),
    });
  }
}

export async function runAba509Job(ctx: RunContext, opts: Aba509Options) {
  const src = await ensureDataSource(ctx.db, SOURCES.aba509);
  const years = await yearsToImport(ctx, opts.years);
  if (!years) return {};
  const summary: Record<string, unknown> = {};

  for (const year of years) {
    if (year < SUPPORTED_509_YEARS.min) {
      await recordError(ctx, {
        stage: "parse",
        code: "unsupported_layout",
        message: `509 compilations before ${SUPPORTED_509_YEARS.min} use a different section layout that this parser does not import.`,
        details: { year },
      });
      continue;
    }
    const resolver = await schoolResolver(ctx, "509", year, opts.school);
    const { sections } = await fetch509SectionList(year);
    ctx.log(`509 ${year}: ${resolver.listSize} schools, ${sections.length} sections`);
    const yearSummary: Record<string, number> = {};

    for (const key of Object.keys(PARSERS) as SectionKey[]) {
      await importYearSection(ctx, { src, year, key, sections, resolver }, yearSummary);
    }
    const st = resolver.stats();
    summary[String(year)] = {
      ...yearSummary,
      schoolsNotInCurrentDirectory: st.notInDirectory,
      unresolvedNames: st.unknownNames,
    };
  }
  return summary;
}

type Resolver = Awaited<ReturnType<typeof schoolResolver>>;

async function preloadSection(ctx: RunContext, key: SectionKey, year: number) {
  const byYear = <T extends { reportYear: PgColumn }>(t: T) => eq(t.reportYear, year);
  switch (key) {
    case "basics":
      return preload(ctx, aba509Basics, ["lawSchoolId", "reportYear"], byYear(aba509Basics));
    case "firstYear":
      return preload(
        ctx,
        admissionsStatistics,
        ["lawSchoolId", "reportYear", "cohort"],
        byYear(admissionsStatistics),
      );
    case "enrollment":
      return preload(
        ctx,
        enrollmentStatistics,
        ["lawSchoolId", "reportYear"],
        byYear(enrollmentStatistics),
      );
    case "grants":
      return preload(
        ctx,
        scholarshipStatistics,
        ["lawSchoolId", "reportYear", "cohort"],
        byYear(scholarshipStatistics),
      );
    case "tuition": {
      const ay = `${year}-${year + 1}`;
      await preload(
        ctx,
        tuitionCosts,
        ["lawSchoolId", "academicYear", "track", "residency", "basis"],
        eq(tuitionCosts.academicYear, ay),
      );
      await preload(
        ctx,
        costOfAttendanceComponents,
        ["lawSchoolId", "academicYear", "component", "track", "residency", "label"],
        eq(costOfAttendanceComponents.academicYear, ay),
      );
      return preload(
        ctx,
        conditionalScholarshipStatistics,
        ["lawSchoolId", "reportYear", "academicYear"],
        byYear(conditionalScholarshipStatistics),
      );
    }
    case "attrition":
      return preload(
        ctx,
        attritionStatistics,
        ["lawSchoolId", "reportYear", "jdLevel"],
        byYear(attritionStatistics),
      );
    case "transfers":
      return preload(
        ctx,
        transferStatistics,
        ["lawSchoolId", "reportYear"],
        byYear(transferStatistics),
      );
    case "faculty":
      return preload(
        ctx,
        facultyStatistics,
        ["lawSchoolId", "reportYear"],
        byYear(facultyStatistics),
      );
    case "curricular":
      return preload(
        ctx,
        curricularStatistics,
        ["lawSchoolId", "reportYear"],
        byYear(curricularStatistics),
      );
  }
}

type SectionBase = { snapshotId: string | null; parserVersion: string };
type SectionImporter = (
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
) => Promise<number>;

async function importBasicsSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseBasics(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    await applyRecord(ctx, {
      ...base,
      table: aba509Basics,
      tableName: "aba509_basics",
      key: { lawSchoolId: s.id, reportYear: year },
      values: record,
      lawSchoolId: s.id,
      checks: [
        nonNegative("application_fee", record.applicationFeeAmount),
        // Quarter-system schools report up to ~135 units.
        checkRange("credit_hours", record.creditHoursRequired, 60, 150),
      ],
    });
    // The school type (public/private) comes from the school's own 509 report.
    const type = record.schoolType?.toLowerCase();
    if (type === "public" || type === "private") {
      await ctx.db.update(lawSchools).set({ institutionType: type }).where(eq(lawSchools.id, s.id));
    }
    n++;
  }
  return n;
}

async function importFirstYearSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseFirstYearClass(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    for (const c of record) {
      const checks: CheckResult[] = [
        ...lsatChecks(c.lsat25, c.lsat50, c.lsat75),
        ...gpaChecks(c.gpa25, c.gpa50, c.gpa75),
        percentCheck("acceptance_rate", c.acceptanceRate),
        nonNegative("applications", c.applications),
        nonNegative("offers", c.offers),
        ...(["greVerbal", "greQuant"] as const).flatMap((g) => [
          checkRange(`${g}_25`, c[`${g}25`], 130, 170),
          checkRange(`${g}_50`, c[`${g}50`], 130, 170),
          checkRange(`${g}_75`, c[`${g}75`], 130, 170),
          checkOrderedPercentiles(`${g}_ordered`, c[`${g}25`], c[`${g}50`], c[`${g}75`]),
        ]),
        checkRange("gre_writing_50", c.greWriting50, 0, 6),
      ];
      if (c.cohort === "all") {
        checks.push(
          checkSum(
            "first_year_total",
            [c.enrolleesFromPool, c.otherFirstYearEnrollees],
            c.firstYearEnrollment,
          ),
        );
        if (c.applications !== null && c.offers !== null && c.offers > c.applications) {
          checks.push({
            rule: "offers_le_applications",
            passed: false,
            message: `${c.offers} offers > ${c.applications} applications`,
          });
        }
      }
      const { cohort, ...values } = c;
      await applyRecord(ctx, {
        ...base,
        table: admissionsStatistics,
        tableName: "admissions_statistics",
        key: { lawSchoolId: s.id, reportYear: year, cohort },
        values,
        lawSchoolId: s.id,
        checks,
      });
    }
    // A school offering a program is evidenced by reported first-year enrollment in it.
    if (record.some((r) => r.cohort === "full_time"))
      await ctx.db.update(lawSchools).set({ offersFullTime: true }).where(eq(lawSchools.id, s.id));
    n++;
  }
  return n;
}

async function importEnrollmentSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseEnrollment(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    await applyRecord(ctx, {
      ...base,
      table: enrollmentStatistics,
      tableName: "enrollment_statistics",
      key: { lawSchoolId: s.id, reportYear: year },
      values: record,
      lawSchoolId: s.id,
      checks: [
        checkSum("jd_total", [record.jd1, record.jd2, record.jd3, record.jd4], record.totalJd),
        nonNegative("total_jd", record.totalJd),
      ],
    });
    n++;
  }
  return n;
}

async function importGrantsSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseGrants(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    for (const g of record) {
      const { cohort, ...values } = g;
      await applyRecord(ctx, {
        ...base,
        table: scholarshipStatistics,
        tableName: "scholarship_statistics",
        key: { lawSchoolId: s.id, reportYear: year, cohort },
        values,
        lawSchoolId: s.id,
        checks: [
          checkSum(
            "grant_buckets",
            [g.lessThanHalf, g.halfToFull, g.fullTuition, g.moreThanFull],
            g.receivingGrants,
          ),
          percentCheck("receiving_pct", g.receivingGrantsPct),
          checkOrderedPercentiles("grant_ordered", g.grant25, g.grant50, g.grant75),
          nonNegative("grant_25", g.grant25),
        ],
      });
    }
    n++;
  }
  return n;
}

function reducedLeReceiving(cs: {
  studentsReceiving: number | null;
  reducedOrEliminated: number | null;
}): CheckResult {
  return cs.studentsReceiving !== null &&
    cs.reducedOrEliminated !== null &&
    cs.reducedOrEliminated > cs.studentsReceiving
    ? {
        rule: "reduced_le_receiving",
        passed: false,
        message: `${cs.reducedOrEliminated} > ${cs.studentsReceiving}`,
      }
    : { rule: "reduced_le_receiving", passed: true };
}

async function importTuitionSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseTuition(sheet, year)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    for (const t of record.tuition) {
      await applyRecord(ctx, {
        ...base,
        table: tuitionCosts,
        tableName: "tuition_costs",
        key: {
          lawSchoolId: s.id,
          academicYear: record.academicYear,
          track: t.track,
          residency: t.residency,
          basis: t.basis,
        },
        values: {
          reportYear: year,
          tuition: t.tuition,
          fees: t.fees,
          tuitionGuarantee: record.tuitionGuarantee,
        },
        lawSchoolId: s.id,
        checks: [
          nonNegative("tuition", t.tuition),
          nonNegative("fees", t.fees),
          checkRange("tuition_plausible", t.tuition, 0, t.basis === "annual" ? 150_000 : 10_000),
        ],
      });
    }
    for (const l of record.living) {
      await applyRecord(ctx, {
        ...base,
        table: costOfAttendanceComponents,
        tableName: "cost_of_attendance_components",
        key: {
          lawSchoolId: s.id,
          academicYear: record.academicYear,
          component: l.component,
          track: "full_time",
          residency: "any",
          label: l.label,
        },
        values: { amount: l.amount, isSchoolEstimate: true },
        lawSchoolId: s.id,
        checks: [
          nonNegative("living", l.amount),
          checkRange("living_plausible", l.amount, 0, 150_000),
        ],
      });
    }
    for (const cs of record.conditional) {
      await applyRecord(ctx, {
        ...base,
        table: conditionalScholarshipStatistics,
        tableName: "conditional_scholarship_statistics",
        key: { lawSchoolId: s.id, reportYear: year, academicYear: cs.academicYear },
        values: {
          offersConditionalScholarships: record.offersConditionalScholarships,
          studentsReceiving: cs.studentsReceiving,
          reducedOrEliminated: cs.reducedOrEliminated,
        },
        lawSchoolId: s.id,
        checks: [nonNegative("receiving", cs.studentsReceiving), reducedLeReceiving(cs)],
      });
    }
    n++;
  }
  return n;
}

async function importAttritionSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseAttrition(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    for (const a of record) {
      const { jdLevel, ...values } = a;
      await applyRecord(ctx, {
        ...base,
        table: attritionStatistics,
        tableName: "attrition_statistics",
        key: { lawSchoolId: s.id, reportYear: year, jdLevel },
        values,
        lawSchoolId: s.id,
        checks: [
          percentCheck("academic_pct", a.academicPct),
          percentCheck("other_pct", a.otherPct),
          nonNegative("academic", a.academic),
        ],
      });
    }
    n++;
  }
  return n;
}

async function importTransfersSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseTransfers(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    await applyRecord(ctx, {
      ...base,
      table: transferStatistics,
      tableName: "transfer_statistics",
      key: { lawSchoolId: s.id, reportYear: year },
      values: record,
      lawSchoolId: s.id,
      checks: [
        ...gpaChecks(record.transferGpa25, record.transferGpa50, record.transferGpa75),
        nonNegative("in", record.transfersIn),
      ],
    });
    n++;
  }
  return n;
}

async function importFacultySection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseFaculty(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    await applyRecord(ctx, {
      ...base,
      table: facultyStatistics,
      tableName: "faculty_statistics",
      key: { lawSchoolId: s.id, reportYear: year },
      values: record,
      lawSchoolId: s.id,
      checks: [
        checkSum(
          "faculty_total",
          [record.fullTimeFaculty, record.nonFullTimeFaculty],
          record.totalFaculty,
        ),
        checkSum(
          "faculty_ft_gender",
          [
            record.fullTimeMen,
            record.fullTimeWomen,
            record.fullTimeAnotherGender,
            record.fullTimeGenderNotReported,
          ],
          record.fullTimeFaculty,
        ),
      ],
    });
    n++;
  }
  return n;
}

async function importCurricularSection(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  resolver: Resolver,
  base: SectionBase,
): Promise<number> {
  let n = 0;
  for (const { schoolName, record } of parseCurricular(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    await applyRecord(ctx, {
      ...base,
      table: curricularStatistics,
      tableName: "curricular_statistics",
      key: { lawSchoolId: s.id, reportYear: year },
      values: record,
      lawSchoolId: s.id,
      checks: [
        record.clinicPositionsAvailable !== null &&
        record.clinicPositionsFilled !== null &&
        record.clinicPositionsFilled > record.clinicPositionsAvailable
          ? {
              rule: "clinic_filled_le_available",
              passed: false,
              message: `${record.clinicPositionsFilled} > ${record.clinicPositionsAvailable}`,
            }
          : { rule: "clinic_filled_le_available", passed: true },
      ],
    });
    n++;
  }
  return n;
}

const SECTION_IMPORTERS: Record<SectionKey, SectionImporter> = {
  basics: importBasicsSection,
  firstYear: importFirstYearSection,
  enrollment: importEnrollmentSection,
  grants: importGrantsSection,
  tuition: importTuitionSection,
  attrition: importAttritionSection,
  transfers: importTransfersSection,
  faculty: importFacultySection,
  curricular: importCurricularSection,
};

async function importSection(
  ctx: RunContext,
  key: SectionKey,
  sheet: Sheet,
  year: number,
  snapshotId: string | null,
  resolver: Resolver,
): Promise<number> {
  const base = { snapshotId, parserVersion: PARSER_VERSION_509 };
  return SECTION_IMPORTERS[key](ctx, sheet, year, resolver, base);
}

async function importDemographics(
  ctx: RunContext,
  sheet: Sheet,
  year: number,
  snapshotId: string | null,
  resolver: Resolver,
): Promise<number | null> {
  if (year < DEMOGRAPHICS_MIN_YEAR) return null;
  const missing = missingRequiredHeaders("demographics", sheet);
  if (missing.length) {
    await recordError(ctx, {
      stage: "parse",
      code: "schema_changed",
      message: `509 ${year} demographics columns missing: ${missing.join(", ")}. Not imported.`,
      details: { year, section: "demographics", missing },
    });
    return 0;
  }
  await preload(
    ctx,
    enrollmentDemographics,
    ["lawSchoolId", "reportYear", "group"],
    eq(enrollmentDemographics.reportYear, year),
  );
  let n = 0;
  for (const { schoolName, record } of parseDemographics(sheet)) {
    const s = resolver.resolve(schoolName);
    if (!s) continue;
    const byGroup = new Map(record.map((r) => [r.group, r]));
    const total = byGroup.get("total");
    for (const g of record) {
      const { group, ...values } = g;
      const checks: CheckResult[] = [
        nonNegative("demographics_total", g.total),
        checkSum(
          "demographics_gender_sum",
          [g.men, g.women, g.anotherGender, g.genderNotReported],
          g.total,
          { breakdownOptional: true },
        ),
      ];
      // A shifted column shows up as a group larger than the school, or groups that do not add up.
      if (group !== "total" && total?.total != null && g.total != null && g.total > total.total) {
        checks.push({
          rule: "demographics_group_le_total",
          passed: false,
          message: `${g.total} > ${total.total}`,
        });
      }
      if (group === "total") {
        const parts = record
          .filter((r) => r.group !== "total" && r.group !== "people_of_color")
          .map((r) => r.total);
        checks.push(checkSum("demographics_groups_sum", parts, g.total));
      }
      await applyRecord(ctx, {
        snapshotId,
        parserVersion: PARSER_VERSION_509,
        table: enrollmentDemographics,
        tableName: "enrollment_demographics",
        key: { lawSchoolId: s.id, reportYear: year, group },
        values,
        lawSchoolId: s.id,
        checks,
      });
    }
    n++;
  }
  return n;
}
