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
  },
  aba509: {
    key: "aba_509",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Standard 509 Information Reports",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/Disclosure509.aspx`,
    description:
      "Standard 509 consumer information that every ABA-approved law school must disclose: admissions, tuition and living expenses, grants and scholarships, enrollment, attrition, transfers, faculty and curriculum.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
  },
  abaEmployment: {
    key: "aba_employment",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Employment Outcomes",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/EmploymentOutcomes.aspx`,
    description:
      "Graduate employment outcomes reported under ABA Standard 509, per graduating class.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
  },
  abaBar: {
    key: "aba_bar_passage",
    organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
    title: "ABA Required Disclosures — Bar Passage Outcomes",
    homepageUrl: `${ABA_DISCLOSURES_SITE}/BarPassageOutcomes.aspx`,
    description:
      "First-time and two-year ultimate bar passage outcomes reported under ABA Standard 316.",
    usageNotes: "Official public-disclosure data published by the ABA for consumer use.",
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
  },
} satisfies Record<string, SourceDef>;
