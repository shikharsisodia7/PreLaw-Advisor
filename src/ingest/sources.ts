import type { SourceDef } from "./store";
import { ABA_DISCLOSURES_SITE } from "./aba/api";
import { COUNCIL_LIST_BASE } from "./aba/councilList";

/** Every external data source PreLaw Advisor ingests from. */
export const SOURCES = {
  abaCouncilList: {
    key: "aba_council_list",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "Council-Approved Law Schools",
    homepageUrl: `${COUNCIL_LIST_BASE}/`,
    description:
      "The ABA Council's official lists of approved and provisionally approved law schools, including status markers for probation and teach-out plans, part-time programs and distance-education J.D. programs.",
    usageNotes: "Public listing. Used for accreditation status and program-format facts only.",
    sourceType: "aba",
    authorityLevel: 3,
    dataCategories: ["accreditation", "program_formats"],
    retrievalMethod: "browser",
    automatedAccess: "unknown",
    termsNote:
      "ABA site sits behind a bot challenge; the job falls back to installed Chrome or saved HTML.",
    verificationFrequencyDays: 180,
  },
  aba509: {
    key: "aba_509",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Standard 509 Information Reports",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/requiredDisclosure`,
    description:
      "Standard 509 consumer information that every ABA-approved law school must disclose: admissions, tuition and living expenses, grants and scholarships, enrollment, attrition, transfers, faculty and curriculum.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
    sourceType: "aba",
    authorityLevel: 3,
    dataCategories: ["admissions", "tuition", "grants", "enrollment", "attrition", "faculty"],
    retrievalMethod: "download",
    automatedAccess: "allowed",
    verificationFrequencyDays: 365,
  },
  abaEmployment: {
    key: "aba_employment",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Employment Outcomes",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/employmentOutcomes`,
    description:
      "Graduate employment outcomes reported under ABA Standard 509, per graduating class.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
    sourceType: "aba",
    authorityLevel: 3,
    dataCategories: ["employment_outcomes"],
    retrievalMethod: "download",
    automatedAccess: "allowed",
    verificationFrequencyDays: 365,
  },
  abaBar: {
    key: "aba_bar_passage",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Bar Passage Outcomes",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/barPassageOutcomes`,
    description:
      "First-time and two-year ultimate bar passage outcomes reported under ABA Standard 316.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
    sourceType: "aba",
    authorityLevel: 3,
    dataCategories: ["bar_passage"],
    retrievalMethod: "download",
    automatedAccess: "allowed",
    verificationFrequencyDays: 365,
  },
  schoolWebsite: {
    key: "school_official_website",
    organization: "Individual law schools",
    title: "Official law school admissions websites",
    homepageUrl:
      "https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools/",
    description:
      "Each law school's own admissions, application, tuition and financial-aid pages, used for cycle-specific application requirements and deadlines.",
    usageNotes:
      "Crawled politely (robots.txt respected, rate-limited, identified user agent). Extracted values enter the review queue before publication.",
    sourceType: "law_school",
    authorityLevel: 1,
    dataCategories: ["requirements", "deadlines", "tuition", "financial_aid"],
    retrievalMethod: "crawl",
    automatedAccess: "allowed",
    termsNote: "robots.txt checked per host before every fetch.",
    verificationFrequencyDays: 90,
  },
  schoolPrograms: {
    key: "school_official_programs",
    organization: "Individual law schools",
    title: "Official law school academic program pages",
    homepageUrl:
      "https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools/",
    description:
      "Each law school's own pages listing its degrees, joint degrees, certificates, concentrations, clinics, centers, journals and advocacy programs.",
    usageNotes:
      "Crawled politely (robots.txt respected, rate-limited, identified user agent). Every program found enters the review queue before publication.",
    sourceType: "law_school",
    authorityLevel: 1,
    dataCategories: ["programs", "degrees", "clinics", "journals"],
    retrievalMethod: "crawl",
    automatedAccess: "allowed",
    termsNote: "robots.txt checked per host before every fetch.",
    verificationFrequencyDays: 180,
  },
  ncesCip: {
    key: "nces_cip_2020",
    organization: "National Center for Education Statistics",
    title: "Classification of Instructional Programs (CIP) 2020",
    homepageUrl: "https://nces.ed.gov/ipeds/cipcode/",
    description:
      "The federal taxonomy of instructional programs, used as the normalized vocabulary for undergraduate fields of study.",
    usageNotes:
      "Public federal statistical standard. Codes and titles are stored; definitions are linked, not copied.",
    sourceType: "government",
    authorityLevel: 5,
    dataCategories: ["undergraduate_fields"],
    retrievalMethod: "download",
    automatedAccess: "allowed",
    verificationFrequencyDays: 730,
  },
  wikidata: {
    key: "wikidata_law_schools",
    organization: "Wikimedia Foundation",
    title: "Wikidata: instances of law school",
    homepageUrl: "https://www.wikidata.org/",
    description:
      "Openly licensed (CC0) structured data listing law schools worldwide with country, city, website and founding year.",
    usageNotes:
      "Community-maintained, so coverage is uneven by country. Used only to list schools; admissions facts come from each school's own pages.",
    sourceType: "secondary",
    authorityLevel: 8,
    dataCategories: ["world_directory"],
    retrievalMethod: "api",
    automatedAccess: "allowed",
    termsNote: "CC0 data via the public SPARQL endpoint.",
    verificationFrequencyDays: 180,
  },
  calBarSchools: {
    key: "calbar_law_schools",
    organization: "State Bar of California, Committee of Bar Examiners",
    title: "Law Schools in California",
    homepageUrl: "https://www.calbar.ca.gov/admissions/law-schools/law-schools-directory",
    description:
      "The State Bar's own directory of California law schools: ABA-approved, jointly accredited, State Bar-accredited and registered unaccredited schools.",
    usageNotes:
      "Public listing. Used only to state how the State Bar classifies a school outside the ABA list; each entry links back to this page.",
    sourceType: "state_bar",
    authorityLevel: 6,
    dataCategories: ["accreditation"],
    retrievalMethod: "crawl",
    automatedAccess: "unknown",
    verificationFrequencyDays: 180,
  },
  lsacLsat: {
    key: "lsac_lsat",
    organization: "Law School Admission Council",
    title: "LSAC: About the LSAT, test format, scoring and policies",
    homepageUrl: "https://www.lsac.org/lsat",
    description:
      "LSAC's public pages describing the LSAT format, scoring, score preview, cancellation and testing limits. Cited on the LSAT guide; never scraped and no LSAC account data is read.",
    usageNotes:
      "Facts are entered by hand from the public pages with the URL and date checked. LSAT questions are never copied.",
    sourceType: "lsac",
    authorityLevel: 2,
    dataCategories: ["lsat_format", "lsat_policies"],
    retrievalMethod: "manual",
    automatedAccess: "disallowed",
    termsNote: "No automated access to LSAC sites; students enter their own scores.",
    verificationFrequencyDays: 90,
  },
  ncbeDirectory: {
    key: "ncbe_jurisdictions",
    organization: "National Conference of Bar Examiners",
    title: "NCBE: Bar admission agencies, MPRE and NextGen bar exam",
    homepageUrl: "https://www.ncbex.org/",
    description:
      "NCBE's public directory of bar admission agencies, MPRE requirements and minimum scores, and NextGen bar exam adoption dates by jurisdiction.",
    usageNotes:
      "Used for bar-admission facts. Each jurisdiction page links to its own admitting authority, which governs.",
    sourceType: "ncbe",
    authorityLevel: 4,
    dataCategories: ["bar_jurisdictions", "mpre"],
    retrievalMethod: "manual",
    automatedAccess: "unknown",
    verificationFrequencyDays: 180,
  },
  ncbeCompGuide: {
    key: "ncbe_comp_guide",
    organization: "National Conference of Bar Examiners",
    title: "NCBE Comprehensive Guide to Bar Admission Requirements (online charts)",
    homepageUrl: "https://reports.ncbex.org/charts/",
    description:
      "NCBE's per-jurisdiction charts on legal education, foreign legal education, character and fitness, UBE score transfer, MPRE time limits, admission on motion and NextGen dates.",
    usageNotes:
      "Read for bar admission requirement facts (npm run data:bar-requirements). robots.txt allows all paths with a 10-second crawl delay. Values are stored as structured data with plain-language summaries; NCBE's text is not reproduced.",
    sourceType: "ncbe",
    authorityLevel: 4,
    dataCategories: ["bar_requirements"],
    retrievalMethod: "manual",
    automatedAccess: "allowed",
    verificationFrequencyDays: 180,
  },
  blsOoh: {
    key: "bls_ooh",
    organization: "U.S. Bureau of Labor Statistics",
    title: "Occupational Outlook Handbook and Occupational Employment and Wage Statistics",
    homepageUrl: "https://www.bls.gov/ooh/legal/",
    description:
      "Federal statistics on employment, median pay and projected growth by occupation (SOC code), used on legal career pages.",
    usageNotes:
      "Only figures read from the BLS page for the exact SOC code are shown, with the data year. Wages are national medians, not offers.",
    sourceType: "government",
    authorityLevel: 5,
    dataCategories: ["career_wages", "career_outlook"],
    retrievalMethod: "manual",
    automatedAccess: "unknown",
    termsNote: "bls.gov refuses scripted requests; figures are entered by hand with the page URL.",
    verificationFrequencyDays: 365,
  },
  federalStudentAid: {
    key: "federal_student_aid",
    organization: "U.S. Department of Education, Federal Student Aid",
    title: "Federal Student Aid: loan interest rates, fees and limits",
    homepageUrl: "https://studentaid.gov/understand-aid/types/loans/interest-rates",
    description:
      "Official federal loan rates, origination fees, borrowing limits and repayment plans for graduate and professional students.",
    usageNotes:
      "Used as labeled defaults in the financial planner. Students can change every assumption.",
    sourceType: "government",
    authorityLevel: 5,
    dataCategories: ["loan_rates", "loan_limits"],
    retrievalMethod: "manual",
    automatedAccess: "unknown",
    verificationFrequencyDays: 180,
  },
} satisfies Record<string, SourceDef>;
