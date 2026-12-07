import { politeFetch, type FetchResult } from "../http";

/**
 * Client for the ABA Required Disclosures backend that powers
 * https://www.abarequireddisclosures.org (the official Standard 509, employment and
 * bar-passage disclosure site of the ABA Section of Legal Education and Admissions to the Bar).
 * Endpoints were identified from the site's own published front-end bundle.
 */
export const ABA_DISCLOSURES_SITE = "https://www.abarequireddisclosures.org";
export const ABA_API_BASE =
  process.env.ABA_API_BASE || "https://backend.abarequireddisclosures.org/api";

const XLSX = /spreadsheetml|octet-stream|excel/i;
const PDF = /pdf|octet-stream/i;
const JSON_CT = /json/i;

function url(path: string, params: Record<string, string | number>): string {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return `${ABA_API_BASE}/${path}?${qs.toString()}`;
}

const politeness = { minHostIntervalMs: 750, timeoutMs: 120_000, retries: 3 } as const;

export type SchoolListKind = "509" | "employment" | "bar";

const LIST_PATH: Record<SchoolListKind, string> = {
  "509": "Master/GetUniversityListByYear",
  employment: "Master/GetEQUniversityListByYear",
  bar: "Master/GetBAQUniversityListByYear",
};

export type DisclosureSchool = { schoolCode: number; schoolName: string; schoolYear: number };

export async function fetchSchoolList(
  kind: SchoolListKind,
  year: number,
): Promise<{ result: FetchResult; schools: DisclosureSchool[] }> {
  const result = await politeFetch(url(LIST_PATH[kind], { schoolYear: year }), {
    ...politeness,
    accept: JSON_CT,
  });
  if (!result.ok) return { result, schools: [] };
  const data = JSON.parse(result.body.toString("utf8")) as {
    universityListEntities?: DisclosureSchool[];
    isSuccess?: boolean;
  };
  return { result, schools: data.universityListEntities ?? [] };
}

export async function fetch509SectionList(
  year: number,
): Promise<{ result: FetchResult; sections: string[] }> {
  const result = await politeFetch(
    url("AnnualQuestionnaire/Get509SectionListByYear", { schoolYear: year }),
    {
      ...politeness,
      accept: JSON_CT,
    },
  );
  if (!result.ok) return { result, sections: [] };
  const data = JSON.parse(result.body.toString("utf8")) as {
    std509SectionEntities?: { sectionName: string }[];
  };
  return { result, sections: (data.std509SectionEntities ?? []).map((s) => s.sectionName) };
}

/** The ABA's API spells this parameter "scetionName". */
export function compilation509Url(year: number, section: string): string {
  return url("AnnualQuestionnaire/GetAllCompilationData", { year, scetionName: section });
}

export function fetch509Compilation(year: number, section: string): Promise<FetchResult> {
  return politeFetch(compilation509Url(year, section), { ...politeness, accept: XLSX });
}

export function employmentCompilationUrl(year: number): string {
  return url("EmploymentOutcomes/GenerateEQCompilationReport", { year });
}

export function fetchEmploymentCompilation(year: number): Promise<FetchResult> {
  return politeFetch(employmentCompilationUrl(year), { ...politeness, accept: XLSX });
}

export const BAR_SECTIONS = {
  firstTime: "First Time Bar Passage",
  ultimate: "Two-Year Ultimate Bar Passage",
} as const;

export function barCompilationUrl(year: number, section: string): string {
  return url("BarPassageOutcomes/GenerateBarPassageCompilationReport", {
    year,
    sectionName: section,
  });
}

export function fetchBarCompilation(year: number, section: string): Promise<FetchResult> {
  return politeFetch(barCompilationUrl(year, section), { ...politeness, accept: XLSX });
}

export function individual509Url(schoolCode: number, year: number): string {
  return url("AnnualQuestionnaire/GenerateIndividualDisclosure509Report", {
    schoolId: schoolCode,
    year,
  });
}

export function fetchIndividual509Pdf(schoolCode: number, year: number): Promise<FetchResult> {
  return politeFetch(individual509Url(schoolCode, year), { ...politeness, accept: PDF });
}
