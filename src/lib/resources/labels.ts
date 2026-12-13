/**
 * Resource Library vocabulary: categories, audiences, resource types and organization types.
 * The keys match the CHECK constraints in drizzle/0032_resource_library.sql.
 */

export const RESOURCE_CATEGORIES = [
  "law_school_admissions",
  "lsat",
  "gre",
  "lsac_cas",
  "personal_statements",
  "supplemental_essays",
  "recommendations",
  "resumes",
  "interviews",
  "character_fitness",
  "fee_waivers",
  "scholarships",
  "financial_aid",
  "legal_experience",
  "undergraduate_preparation",
  "legal_careers",
  "bar_admission",
  "international",
  "transfer_admissions",
  "prelaw_advising",
] as const;
export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  law_school_admissions: "Law school admissions",
  lsat: "LSAT",
  gre: "GRE",
  lsac_cas: "LSAC and CAS",
  personal_statements: "Personal statements",
  supplemental_essays: "Supplemental essays and addenda",
  recommendations: "Letters of recommendation",
  resumes: "Résumés",
  interviews: "Interviews",
  character_fitness: "Character and fitness",
  fee_waivers: "Application fee waivers",
  scholarships: "Scholarships",
  financial_aid: "Financial aid and loans",
  legal_experience: "Legal experience",
  undergraduate_preparation: "Undergraduate preparation",
  legal_careers: "Legal careers",
  bar_admission: "Bar admission",
  international: "International legal education",
  transfer_admissions: "Transfer admissions",
  prelaw_advising: "Pre-law advising",
};

/** One line per category for its landing section. Our own words. */
export const CATEGORY_DESCRIPTIONS: Record<ResourceCategory, string> = {
  law_school_admissions:
    "How J.D. admissions works, where to find the list of ABA-approved law schools, and the official disclosures each school publishes.",
  lsat: "The test's format, registration, scoring, accommodations and the free official practice material from its owner, LSAC.",
  gre: "The GRE General Test from ETS, which some law schools accept in place of the LSAT. Check each school's own policy.",
  lsac_cas:
    "The Law School Admission Council's application services: your LSAC account, the Credential Assembly Service and the report schools receive.",
  personal_statements:
    "What a personal statement is for and how writing centers suggest approaching it. Each school's own prompt comes first.",
  supplemental_essays:
    "Optional essays, diversity statements and addenda (for example, explaining a grade or a test history), as schools and writing centers describe them.",
  recommendations:
    "Whom to ask, when to ask, and how letters reach law schools through LSAC's letter service.",
  resumes:
    "Building the résumé most law schools ask for, from university writing and career centers.",
  interviews:
    "Most law schools do not interview, and those that do usually invite applicants. University pre-law offices explain how to prepare.",
  character_fitness:
    "Bar admission authorities review an applicant's character and fitness. Law school applications ask related questions, so honest, complete disclosure matters early.",
  fee_waivers: "Official fee waiver and fee reduction programs for the LSAT, CAS and GRE.",
  scholarships:
    "Where to search for outside scholarships and how schools report the grants they award.",
  financial_aid:
    "Federal student aid, loan terms, repayment and Public Service Loan Forgiveness, from the U.S. Department of Education and other public sources.",
  legal_experience:
    "Internships, court programs and pipeline programs open to undergraduates, from the organizations that run them.",
  undergraduate_preparation:
    "There is no required pre-law major. These resources describe the skills and exposure that help, and free primary legal sources to read.",
  legal_careers:
    "What lawyers and legal professionals do, employment data, and public interest and government career paths.",
  bar_admission:
    "Licensing after law school: the bar exam, the MPRE, NextGen and each jurisdiction's admitting authority.",
  international:
    "For applicants educated outside the United States and for U.S. graduates looking abroad: credential evaluation, English tests, visas and foreign-educated bar eligibility.",
  transfer_admissions:
    "Moving from one law school to another after the first year: credit rules and what schools report about transfers.",
  prelaw_advising:
    "National and regional associations of pre-law advisors and the resources official bodies publish for advisors.",
};

export const AUDIENCES = ["students", "advisors", "both"] as const;
export type ResourceAudience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABELS: Record<ResourceAudience, string> = {
  students: "Students",
  advisors: "Advisors",
  both: "Students and advisors",
};

export const RESOURCE_TYPES = [
  "official_guide",
  "official_tool",
  "government_source",
  "data_disclosure",
  "rules_and_standards",
  "directory",
  "professional_organization",
  "advisor_association",
  "nonprofit_program",
  "university_guide",
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  official_guide: "Official guide",
  official_tool: "Official tool",
  government_source: "Government source",
  data_disclosure: "Official data",
  rules_and_standards: "Rules and standards",
  directory: "Directory",
  professional_organization: "Professional organization",
  advisor_association: "Advisor association",
  nonprofit_program: "Nonprofit program",
  university_guide: "University guide",
};

export const ORGANIZATION_TYPES = [
  "testing_and_application",
  "accreditor",
  "bar_admission_authority",
  "federal_government",
  "court",
  "nonprofit",
  "professional_association",
  "advisor_association",
  "university",
] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];
export const ORGANIZATION_TYPE_LABELS: Record<OrganizationType, string> = {
  testing_and_application: "Testing and application services",
  accreditor: "Accreditor (ABA Section of Legal Education)",
  bar_admission_authority: "Bar admission authorities",
  federal_government: "U.S. government",
  court: "Courts",
  nonprofit: "Nonprofit organizations",
  professional_association: "Professional associations",
  advisor_association: "Pre-law advisor associations",
  university: "Universities",
};

export const VERIFICATION_STATUSES = ["verified", "not_machine_verified"] as const;
export type ResourceVerification = (typeof VERIFICATION_STATUSES)[number];

/** The prefix every verification note written in this delegated review carries. */
export const AI_REVIEW_PREFIX = "[Claude (AI assistant) - delegated review for the site owner]";

export function isCategory(v: unknown): v is ResourceCategory {
  return typeof v === "string" && (RESOURCE_CATEGORIES as readonly string[]).includes(v);
}
