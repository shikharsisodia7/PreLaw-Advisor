import {
  AI_REVIEW_PREFIX,
  type OrganizationType,
  type ResourceAudience,
  type ResourceCategory,
  type ResourceType,
  type ResourceVerification,
} from "./labels";
import type { LinkStatus } from "./link-status";

/**
 * Resource Library seed, version-stamped. `npm run data:resources` loads it into
 * `library_resources` idempotently; `npm run data:resources -- check` re-checks every link.
 *
 * Every entry links to an official or authoritative organization's own page. Descriptions are
 * written for PreLaw Advisor and are not copied from the page. No commercial test-prep vendor,
 * ranking publisher or LSAC account page is listed, and nothing here is scraped: each URL was
 * fetched once in this review with the site's honest crawler User-Agent, robots.txt respected.
 *
 * Evidence:
 *  - `fetched`: the page answered HTTP 200 on REVIEWED_ON and its title (recorded) matches the
 *    description. Recorded as verified.
 *  - `blocked`: the site refused automated fetching (HTTP 403 bot protection or a robots.txt
 *    disallow) or rendered its content with JavaScript only. Recorded as "not machine-verified";
 *    the address is listed because the organization is authoritative, and an administrator
 *    should open it in a browser. A blocked fetch is not evidence the page is gone.
 *
 * When a page changes: edit the entry, bump RESOURCE_SEED_VERSION and re-run the loader. Never
 * delete an entry to remove a resource; retire it in /admin/resources so history is kept.
 */

export const RESOURCE_SEED_VERSION = "2026-12-12.2";
/** Date-only. The day every URL below was fetched for this review. */
export const RESOURCE_REVIEWED_ON = "2026-12-12";

export type BlockReason = "http_403" | "robots" | "javascript";

export type SeedEvidence =
  { kind: "fetched"; pageTitle: string } | { kind: "blocked"; reason: BlockReason; basis?: string };

export type SeedResource = {
  slug: string;
  title: string;
  organization: string;
  organizationType: OrganizationType;
  resourceType: ResourceType;
  audience: ResourceAudience;
  /** First category is the primary one (its landing section). */
  categories: ResourceCategory[];
  url: string;
  description: string;
  evidence: SeedEvidence;
};

const BLOCK_TEXT: Record<BlockReason, string> = {
  http_403:
    "The site answered the automated check with HTTP 403 (bot protection), so neither the address nor the content could be confirmed automatically.",
  robots:
    "The site's robots.txt does not allow automated fetching by this crawler, so the page was not fetched.",
  javascript:
    "The page answered (HTTP 200), but its content is rendered by JavaScript, so the description could not be confirmed automatically.",
};

/** What the loader stores for an entry's verification and initial link status. */
export function verificationFor(
  e: SeedEvidence,
  reviewedOn = RESOURCE_REVIEWED_ON,
): {
  verificationStatus: ResourceVerification;
  lastVerifiedOn: string | null;
  verificationNote: string;
  linkStatus: LinkStatus;
} {
  if (e.kind === "fetched")
    return {
      verificationStatus: "verified",
      lastVerifiedOn: reviewedOn,
      verificationNote: `${AI_REVIEW_PREFIX} Fetched ${reviewedOn} with the site's crawler (robots.txt respected): HTTP 200, page title "${e.pageTitle}". The page matches this description.`,
      linkStatus: "ok",
    };
  const basis = e.basis ? ` ${e.basis}` : "";
  return {
    verificationStatus: "not_machine_verified",
    lastVerifiedOn: null,
    verificationNote: `${AI_REVIEW_PREFIX} Not machine-verified (${reviewedOn}). ${BLOCK_TEXT[e.reason]}${basis} Open it in a browser before relying on it.`,
    linkStatus: e.reason === "javascript" ? "ok" : "blocked",
  };
}

const ok = (pageTitle: string): SeedEvidence => ({ kind: "fetched", pageTitle });
const blocked = (reason: BlockReason, basis?: string): SeedEvidence => ({
  kind: "blocked",
  reason,
  basis,
});

const LSAC = {
  organization: "Law School Admission Council (LSAC)",
  organizationType: "testing_and_application",
} as const;
const ETS = { organization: "ETS", organizationType: "testing_and_application" } as const;
const ABA_SECTION = {
  organization: "American Bar Association, Section of Legal Education and Admissions to the Bar",
  organizationType: "accreditor",
} as const;
const NCBE = {
  organization: "National Conference of Bar Examiners (NCBE)",
  organizationType: "bar_admission_authority",
} as const;
const ACCESSLEX = { organization: "AccessLex Institute", organizationType: "nonprofit" } as const;
const FSA = {
  organization: "U.S. Department of Education, Federal Student Aid",
  organizationType: "federal_government",
} as const;
const DOJ = {
  organization: "U.S. Department of Justice",
  organizationType: "federal_government",
} as const;
const USCOURTS = {
  organization: "United States Courts (federal judiciary)",
  organizationType: "court",
} as const;
const BLS = {
  organization: "U.S. Bureau of Labor Statistics",
  organizationType: "federal_government",
} as const;
const WISC = {
  organization: "University of Wisconsin–Madison, Center for Pre-Law Advising",
  organizationType: "university",
} as const;
const KU = {
  organization: "University of Kansas, Jayhawk Pre-Law Advising",
  organizationType: "university",
} as const;
const BROWN = {
  organization: "Brown University, Pre-Law Advising",
  organizationType: "university",
} as const;
const GU = {
  organization: "Georgetown University, Cawley Career Education Center",
  organizationType: "university",
} as const;

const STUDENTAID_BASIS =
  "studentaid.gov is the Department of Education's own site and is already cited on PreLaw Advisor's financial planning pages.";
const ABA_BASIS =
  "americanbar.org sits behind a bot challenge; PreLaw Advisor's school data job reads ABA pages only in a real browser.";

export const RESOURCE_SEED: SeedResource[] = [
  // ── Law school admissions ────────────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-applying-to-law-school",
    title: "Applying to Law School",
    resourceType: "official_guide",
    audience: "both",
    categories: ["law_school_admissions", "lsac_cas"],
    url: "https://www.lsac.org/applying-law-school",
    description:
      "LSAC's starting point for J.D. applicants: how the application process is organized, from creating an account to sending applications through LSAC.",
    evidence: ok("Applying to Law School | The Law School Admission Council | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-steps-to-apply-jd",
    title: "Steps to Apply: J.D. Programs",
    resourceType: "official_guide",
    audience: "students",
    categories: ["law_school_admissions", "lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/steps-apply-jd-programs",
    description:
      "A step-by-step checklist from LSAC for applying to J.D. programs, including when to register for the test, subscribe to CAS and submit applications.",
    evidence: ok("How to Apply for JD Programs | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-jd-application-requirements",
    title: "J.D. Application Requirements",
    resourceType: "official_guide",
    audience: "students",
    categories: [
      "law_school_admissions",
      "personal_statements",
      "recommendations",
      "international",
    ],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/jd-application-requirements",
    description:
      "What a law school needs before it can decide on an application: the CAS or LSAT-only report, transcripts, letters of recommendation, a personal statement, the fee and any school-specific items. It also notes English-proficiency tests for applicants whose first language is not English.",
    evidence: ok("JD Application Requirements | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-academic-record",
    title: "Your Academic Record",
    resourceType: "official_guide",
    audience: "students",
    categories: ["law_school_admissions", "supplemental_essays", "lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/jd-application-requirements/academic-record",
    description:
      "How law schools read undergraduate grades and coursework, and why applicants may want to explain an irregular grade trend in their application.",
    evidence: ok("Academic Record | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-official-guide-jd",
    title: "LSAC Official Guide: Search for Law Schools",
    resourceType: "official_tool",
    audience: "both",
    categories: ["law_school_admissions"],
    url: "https://www.lsac.org/choosing-law-school/find-law-school/jd-programs",
    description:
      "LSAC's searchable guide to ABA-approved J.D. programs, with each school's own profile. Use it alongside the ABA disclosures; PreLaw Advisor does not rank schools.",
    evidence: ok("Search for Law Schools – LSAC Official Guide | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-types-of-law-programs",
    title: "Types of Law Programs",
    resourceType: "official_guide",
    audience: "both",
    categories: ["law_school_admissions", "international"],
    url: "https://www.lsac.org/discover-law/types-law-programs",
    description:
      "An overview of the different law degrees and programs (J.D., LL.M., master's degrees for non-lawyers and certificates) and who each is for.",
    evidence: ok("Types of Law Programs | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-jd-degree-programs",
    title: "J.D. Degree Programs",
    resourceType: "official_guide",
    audience: "students",
    categories: ["law_school_admissions"],
    url: "https://www.lsac.org/discover-law/types-law-programs/jd-degree-programs",
    description:
      "What the Juris Doctor is, how J.D. programs are structured (full-time, part-time and other formats) and why it is the degree that leads to bar admission in the United States.",
    evidence: ok("JD Degree | Juris Doctor Programs | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-access-and-community",
    title: "Access and Community in Law School",
    resourceType: "official_guide",
    audience: "both",
    categories: ["law_school_admissions", "legal_experience"],
    url: "https://www.lsac.org/discover-law/access-and-community-law-school",
    description:
      "LSAC's resources for applicants from many backgrounds, including first-generation, LGBTQ+, rural and disabled applicants, and links to its pipeline programs.",
    evidence: ok("Access and Community in Law School | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-applicants-with-disabilities",
    title: "Applicants with Disabilities",
    resourceType: "official_guide",
    audience: "students",
    categories: ["law_school_admissions", "lsat"],
    url: "https://www.lsac.org/discover-law/access-and-community-law-school/applicants-disabilities",
    description:
      "Information for applicants with disabilities about testing accommodations and about asking law schools for accommodations once admitted.",
    evidence: ok("Applicants with Disabilities | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-law-school-forums",
    title: "Law School Forums and Fairs",
    resourceType: "official_guide",
    audience: "students",
    categories: ["law_school_admissions"],
    url: "https://www.lsac.org/choosing-law-school/law-school-forums-and-fairs",
    description:
      "LSAC's schedule of in-person and virtual law school forums, where applicants can talk with admissions staff from many schools in one place.",
    evidence: ok("Law School Forums and Fairs Near Me | LSAC"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-approved-law-schools",
    title: "ABA-Approved Law Schools",
    resourceType: "directory",
    audience: "both",
    categories: ["law_school_admissions"],
    url: "https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools/",
    description:
      "The Council of the ABA Section of Legal Education's official list of law schools whose J.D. programs are ABA-approved, including provisional approval. PreLaw Advisor's school directory is built from this list.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    ...ABA_SECTION,
    slug: "aba-section-legal-education",
    title: "Section of Legal Education and Admissions to the Bar",
    resourceType: "official_guide",
    audience: "both",
    categories: ["law_school_admissions", "bar_admission"],
    url: "https://www.americanbar.org/groups/legal_education/",
    description:
      "Home of the ABA Section whose Council is recognized by the U.S. Department of Education as the accreditor of J.D. programs. Links to standards, statistics and accreditation news.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    ...ABA_SECTION,
    slug: "aba-standard-509-disclosures",
    title: "ABA Required Disclosures (Standard 509 Reports)",
    resourceType: "data_disclosure",
    audience: "both",
    categories: ["law_school_admissions", "scholarships", "transfer_admissions", "financial_aid"],
    url: "https://www.abarequireddisclosures.org/requiredDisclosure",
    description:
      "Each ABA-approved school's annual Standard 509 report: admissions percentiles, tuition and costs, grants and conditional scholarships, attrition and transfers. PreLaw Advisor's school pages cite these reports.",
    evidence: ok("Standard509Disclosure"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-standards-rules",
    title: "ABA Standards and Rules of Procedure",
    resourceType: "rules_and_standards",
    audience: "advisors",
    categories: ["law_school_admissions", "transfer_admissions"],
    url: "https://www.americanbar.org/groups/legal_education/resources/standards/",
    description:
      "The accreditation standards J.D. programs must meet, including the admissions-test standard and the rules on granting credit for prior law study when a student transfers.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    ...ABA_SECTION,
    slug: "aba-legal-education-statistics",
    title: "Legal Education Statistics",
    resourceType: "data_disclosure",
    audience: "advisors",
    categories: ["law_school_admissions", "prelaw_advising"],
    url: "https://www.americanbar.org/groups/legal_education/resources/statistics/",
    description:
      "Aggregate statistics the ABA Section compiles from school reports: enrollment, degrees awarded, bar passage and employment across all ABA-approved schools.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    organization: "Association of American Law Schools (AALS)",
    organizationType: "professional_association",
    slug: "aals-about",
    title: "Association of American Law Schools",
    resourceType: "professional_organization",
    audience: "advisors",
    categories: ["law_school_admissions", "prelaw_advising"],
    url: "https://www.aals.org/about/",
    description:
      "The nonprofit association of law schools focused on legal education and law faculty. Useful background on how law schools organize themselves as institutions.",
    evidence: ok("About | Association of American Law Schools"),
  },
  {
    ...WISC,
    slug: "wisc-application-timeline",
    title: "Law School Application Timeline (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["law_school_admissions"],
    url: "https://prelaw.wisc.edu/application-timeline/",
    description:
      "A university pre-law office's month-by-month plan for an application cycle, from test planning to submitting applications.",
    evidence: ok("Application Timeline – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...GU,
    slug: "georgetown-application-timeline",
    title: "Law School Application Timeline (Georgetown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["law_school_admissions"],
    url: "https://careercenter.georgetown.edu/major-career-guides/graduate-school-guide/graduate-school-law-school/law-school-application-timeline/",
    description:
      "Georgetown's career center lays out when to take each application step, for students applying straight from college and for those taking time off.",
    evidence: ok(
      "Law School Application Timeline | Cawley Career Education Center | Georgetown University",
    ),
  },
  {
    ...BROWN,
    slug: "brown-early-decision",
    title: "Early Decision and Early Action (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["law_school_admissions"],
    url: "https://prelaw.brown.edu/apply/early-decision-and-early-action",
    description:
      "How binding early decision differs from early action at law schools, and what to weigh before applying under either.",
    evidence: ok("Early Decision and Early Action | Pre-Law Advising | Brown University"),
  },

  // ── LSAT ─────────────────────────────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-lsat",
    title: "The LSAT",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat",
    description:
      "The test owner's hub for the Law School Admission Test: what it measures, how to register, prepare and take it, and how scores work.",
    evidence: ok("Take the LSAT - Law School Admission Test | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-register-lsat",
    title: "Register for the LSAT",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/register-lsat",
    description:
      "How to register for an LSAT administration through your LSAC account, and the policies that apply when you do.",
    evidence: ok("Register for the LSAT | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-lsat-dates",
    title: "LSAT Dates, Deadlines and Score Release Dates",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/LSATdates",
    description:
      "LSAC's official calendar of upcoming test administrations, registration deadlines and score release dates. Always confirm dates here.",
    evidence: ok(
      "LSAT Dates, Deadlines, and Score Release Dates | The Law School Admission Council",
    ),
  },
  {
    ...LSAC,
    slug: "lsac-lsat-cas-fees",
    title: "LSAT and CAS Fees",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat", "lsac_cas", "fee_waivers"],
    url: "https://www.lsac.org/lsat/register-lsat/lsat-cas-fees",
    description:
      "LSAC's current fee table for the LSAT, the Credential Assembly Service, law school reports and optional services, with refund and payment rules.",
    evidence: ok("LSAT & CAS Fees | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-argumentative-writing",
    title: "LSAT Argumentative Writing",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/about/lsat-argumentative-writing",
    description:
      "The writing portion of the LSAT: its format, how it is taken separately from the multiple-choice sections, and why a writing sample must be on file before scores are released.",
    evidence: ok("LSAT Argumentative Writing | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-types-of-lsat-questions",
    title: "Types of LSAT Questions",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/prepare/types-lsat-questions",
    description:
      "LSAC's explanation of the multiple-choice question types on the LSAT, with the skills each one tests.",
    evidence: ok("Types of LSAT Questions | The Law School Admissions Council (LSAC)"),
  },
  {
    ...LSAC,
    slug: "lsac-official-practice-tests",
    title: "Official LSAT Practice Tests",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/prepare/official-lsat-practice-tests",
    description:
      "Where to find official practice tests from the test owner, including the free tests available through LawHub.",
    evidence: ok("Official LSAT Practice Tests | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-lawhub",
    title: "LawHub",
    resourceType: "official_tool",
    audience: "students",
    categories: ["lsat", "undergraduate_preparation"],
    url: "https://www.lsac.org/lawhub",
    description:
      "LSAC's online platform for official LSAT practice in the real test interface, with a free tier and a paid subscription. PreLaw Advisor has no affiliation with it.",
    evidence: ok(
      "LawHub® – LawHub Advantage, Ultimate Law School Prep | The Law School Admission Council",
    ),
  },
  {
    ...LSAC,
    slug: "lsac-lsat-scoring",
    title: "LSAT Scoring",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/lsat-scoring",
    description:
      "How the 120–180 scale is derived from correct answers, what score bands and percentiles mean, and how scores are reported to schools.",
    evidence: ok("LSAT Scoring | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-score-preview",
    title: "LSAT Score Preview",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/lsat-scoring/lsat-score-preview",
    description:
      "The optional service that lets a test taker see a score before deciding whether to keep or cancel it, and its sign-up windows.",
    evidence: ok("LSAT Score Preview | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-retaking-lsat",
    title: "Retaking the LSAT",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/retaking-the-lsat",
    description:
      "What to consider before taking the test again and how schools receive multiple scores.",
    evidence: ok("Retaking the LSAT | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-limits-on-repeating",
    title: "Limits on Repeating the LSAT",
    resourceType: "rules_and_standards",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/about/lsac-policies/limits-on-repeating-lsat",
    description: "LSAC's policy on how many times the LSAT may be taken, and over what period.",
    evidence: ok("Limits on Repeating the Test | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-lsat-accommodations",
    title: "LSAT Accommodations",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/register-lsat/accommodations",
    description:
      "LSAC's policy and process for requesting testing accommodations for a disability, including documentation and deadlines.",
    evidence: ok("LSAT Accommodations | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-getting-ready-test-day",
    title: "Getting Ready for Your LSAT",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/taking-lsat",
    description:
      "Test-day preparation from LSAC: scheduling a testing time, acceptable identification, the intermission and test-day rules.",
    evidence: ok("Getting Ready for Your LSAT | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-lsat-faq",
    title: "LSAT Frequently Asked Questions",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsat"],
    url: "https://www.lsac.org/lsat/frequently-asked-questions-about-lsat",
    description:
      "LSAC's answers to common questions about registering for, taking and scoring the LSAT.",
    evidence: ok("Frequently Asked Questions about the LSAT | The Law School Admission Council"),
  },

  // ── GRE ──────────────────────────────────────────────────────────────────
  {
    ...ETS,
    slug: "ets-gre-general-test",
    title: "About the GRE General Test",
    resourceType: "official_guide",
    audience: "both",
    categories: ["gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/about.html",
    description:
      "The test owner's overview of the GRE General Test: sections, format, test-at-home and test-center options.",
    evidence: ok("Learn About GRE"),
  },
  {
    ...ETS,
    slug: "ets-gre-law-school",
    title: "The GRE for Law School Applicants",
    resourceType: "official_guide",
    audience: "students",
    categories: ["gre", "law_school_admissions"],
    url: "https://www.ets.org/gre/test-takers/admissions-resources/law-school.html",
    description:
      "ETS's page for applicants considering the GRE for law school. Not every law school accepts the GRE; confirm each school's own policy and how it treats an LSAT taken as well.",
    evidence: ok("Law School"),
  },
  {
    ...ETS,
    slug: "ets-gre-for-law-schools",
    title: "The GRE General Test for Law Schools",
    resourceType: "official_guide",
    audience: "advisors",
    categories: ["gre", "prelaw_advising"],
    url: "https://www.ets.org/gre/score-users/law-schools.html",
    description:
      "ETS's information for law schools that accept the GRE, useful to advisors explaining how schools receive and use GRE scores.",
    evidence: ok("The GRE General Test for Law Schools"),
  },
  {
    ...ETS,
    slug: "ets-gre-approved-recipients",
    title: "Schools Accepting GRE Scores",
    resourceType: "directory",
    audience: "students",
    categories: ["gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/scores/send-scores/approved-recipients.html",
    description:
      "ETS's list of institutions approved to receive GRE scores. Being on the list is not the same as a law school accepting the GRE for J.D. admission; check the school's site.",
    evidence: ok("Approved GRE General Test Score Recipients"),
  },
  {
    ...ETS,
    slug: "ets-gre-prepare",
    title: "Official GRE Prep",
    resourceType: "official_guide",
    audience: "students",
    categories: ["gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/prepare.html",
    description: "Free and paid official preparation material from ETS, including practice tests.",
    evidence: ok("Prepare for the Test"),
  },
  {
    ...ETS,
    slug: "ets-gre-scores",
    title: "GRE General Test Scores",
    resourceType: "official_guide",
    audience: "both",
    categories: ["gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/scores.html",
    description:
      "How the GRE is scored, when scores are available and how to send them to schools.",
    evidence: ok("GRE General Test Scores"),
  },
  {
    ...ETS,
    slug: "ets-gre-accommodations",
    title: "GRE Accommodations",
    resourceType: "official_guide",
    audience: "students",
    categories: ["gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/register/disability-accommodations.html",
    description:
      "How to request GRE testing accommodations for a disability or health-related need.",
    evidence: ok("Disability Accommodations for the GRE General Test"),
  },

  // ── LSAC and CAS ─────────────────────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-credential-assembly-service",
    title: "Credential Assembly Service (CAS)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsac_cas", "transfer_admissions"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/credential-assembly-service-cas",
    description:
      "How CAS collects transcripts, letters and test results into one report for each law school, how long a subscription lasts, and how it applies to transfer applicants.",
    evidence: ok("Credential Assembly Service | CAS | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-requesting-transcripts",
    title: "Requesting Transcripts for CAS",
    resourceType: "official_guide",
    audience: "students",
    categories: ["lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/cas/requesting",
    description:
      "How to have every college you attended send transcripts to LSAC, and how LSAC summarizes them for schools.",
    evidence: ok("Requesting Transcripts | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-law-school-reports",
    title: "Law School Reports",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/credential-assembly-service-cas/law-school-reports",
    description:
      "The difference between the CAS Law School Report and the LSAT-only report, and which one a school requires.",
    evidence: ok("Law School Reports | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-candidate-referral-service",
    title: "Candidate Referral Service",
    resourceType: "official_tool",
    audience: "students",
    categories: ["lsac_cas", "law_school_admissions"],
    url: "https://www.lsac.org/choosing-law-school/candidate-referral-service-crs",
    description:
      "An opt-in LSAC service that lets law schools find and contact applicants whose profiles match what they are looking for.",
    evidence: ok("Candidate Referral Service | Get Discovered By Law Schools"),
  },
  {
    ...LSAC,
    slug: "lsac-jd-help-faqs",
    title: "J.D. Help and FAQs",
    resourceType: "official_guide",
    audience: "both",
    categories: ["lsac_cas"],
    url: "https://www.lsac.org/contact/jd-help-and-faqs",
    description:
      "LSAC's help center for J.D. applicants: account, CAS, application and reporting questions, with contact options.",
    evidence: ok("JD Help & FAQs | The Law School Admissions Council"),
  },
  {
    ...LSAC,
    slug: "lsac-misconduct-irregularities",
    title: "Misconduct and Irregularities in the Admission Process",
    resourceType: "rules_and_standards",
    audience: "both",
    categories: ["lsac_cas", "character_fitness"],
    url: "https://www.lsac.org/applying-law-school/misconduct-irregularities",
    description:
      "LSAC's process when an application or test record contains false or misleading information, and how findings are reported to law schools. A reminder that accuracy in every application matters.",
    evidence: ok("Misconduct and Irregularities | The Law School Admission Council"),
  },

  // ── Personal statements ─────────────────────────────────────────────────
  {
    ...WISC,
    slug: "wisc-personal-statements",
    title: "Personal Statements (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["personal_statements"],
    url: "https://prelaw.wisc.edu/personal-statement/",
    description:
      "A pre-law office's guidance on choosing a subject, structuring and revising a law school personal statement.",
    evidence: ok("Personal Statements – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...GU,
    slug: "georgetown-personal-statements",
    title: "Law School Personal Statements (Georgetown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["personal_statements"],
    url: "https://careercenter.georgetown.edu/major-career-guides/graduate-school-guide/graduate-school-law-school/law-school-personal-statements/",
    description:
      "Georgetown's career center on what admissions readers look for in a personal statement and common pitfalls.",
    evidence: ok(
      "Law School Personal Statements | Cawley Career Education Center | Georgetown University",
    ),
  },
  {
    ...BROWN,
    slug: "brown-essays",
    title: "Application Essays (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["personal_statements", "supplemental_essays"],
    url: "https://prelaw.brown.edu/apply/essays",
    description:
      "Brown's pre-law advising on the personal statement and on the optional and supplemental essays some schools invite.",
    evidence: ok("Essays | Pre-Law Advising | Brown University"),
  },
  {
    organization: "University of North Carolina at Chapel Hill, The Writing Center",
    organizationType: "university",
    slug: "unc-application-essays",
    title: "Application Essays (UNC Writing Center)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["personal_statements"],
    url: "https://writingcenter.unc.edu/tips-and-tools/application-essays/",
    description:
      "A university writing center's handout on graduate and professional school application essays: answering the prompt, showing rather than telling, and revising.",
    evidence: ok("Application Essays – The Writing Center"),
  },
  {
    organization: "Purdue University, Online Writing Lab (OWL)",
    organizationType: "university",
    slug: "purdue-owl-personal-statement",
    title: "Writing the Personal Statement (Purdue OWL)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["personal_statements"],
    url: "https://owl.purdue.edu/owl/job_search_writing/preparing_an_application/writing_the_personal_statement/index.html",
    description:
      "Purdue's Online Writing Lab on drafting a personal statement for graduate and professional school applications.",
    evidence: blocked("robots"),
  },

  // ── Supplemental essays and addenda ─────────────────────────────────────
  {
    ...WISC,
    slug: "wisc-optional-essays-addenda",
    title: "Optional Essays and Addenda (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["supplemental_essays"],
    url: "https://prelaw.wisc.edu/optional-essaysaddenda/",
    description:
      "When an optional essay or an addendum (for example, about grades, a test history or a gap) helps an application, and how to keep it short and factual.",
    evidence: ok("Optional Essays/Addenda – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...GU,
    slug: "georgetown-optional-essays-addenda",
    title: "Optional Essays and Addenda (Georgetown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["supplemental_essays"],
    url: "https://careercenter.georgetown.edu/major-career-guides/graduate-school-guide/graduate-school-law-school/1749-2/",
    description:
      "Georgetown's guide to the additional essays law schools may offer (such as diversity or why-this-school essays) and to addenda that explain part of the record.",
    evidence: ok(
      "Optional Essays and Addenda | Cawley Career Education Center | Georgetown University",
    ),
  },

  // ── Letters of recommendation ───────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-letters-of-recommendation",
    title: "Letters of Recommendation through LSAC",
    resourceType: "official_guide",
    audience: "both",
    categories: ["recommendations", "lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/credential-assembly-service-cas/letters-recommendation",
    description:
      "How the LSAC letter of recommendation service works: adding recommenders in your account, how they upload letters, and how letters are assigned to schools.",
    evidence: ok("Letters of Recommendation | The Law School Admission Council"),
  },
  {
    ...WISC,
    slug: "wisc-letters-of-recommendation",
    title: "Letters of Recommendation (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["recommendations"],
    url: "https://prelaw.wisc.edu/letters-of-recommendation/",
    description:
      "Whom to ask for a law school letter, when to ask, and what to give recommenders so they can write a specific letter.",
    evidence: ok("Letters of Recommendation – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...GU,
    slug: "georgetown-letters-of-recommendation",
    title: "Law School Letters of Recommendation (Georgetown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["recommendations"],
    url: "https://careercenter.georgetown.edu/major-career-guides/graduate-school-guide/graduate-school-law-school/law-school-letters-of-recommendation/",
    description:
      "Georgetown's career center on academic versus professional recommenders and how to request letters well ahead of deadlines.",
    evidence: ok(
      "Law School Letters of Recommendation | Cawley Career Education Center | Georgetown University",
    ),
  },
  {
    ...KU,
    slug: "ku-letters-of-recommendation",
    title: "Letters of Recommendation (University of Kansas)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["recommendations"],
    url: "https://prelaw.ku.edu/letters-recommendation",
    description:
      "A pre-law office's advice on choosing recommenders and preparing them, with notes on the LSAC letter service.",
    evidence: ok("Letters of Recommendation | Jayhawk Pre-Law Advising"),
  },
  {
    ...BROWN,
    slug: "brown-letters-of-recommendation",
    title: "Letters of Recommendation (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["recommendations"],
    url: "https://prelaw.brown.edu/apply/letters-recommendation",
    description:
      "Brown's pre-law advising on how many letters to plan for, whom to ask and how to keep recommenders informed.",
    evidence: ok("Letters of Recommendation | Pre-Law Advising | Brown University"),
  },

  // ── Résumés ─────────────────────────────────────────────────────────────
  {
    ...WISC,
    slug: "wisc-resume",
    title: "The Law School Résumé (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["resumes"],
    url: "https://prelaw.wisc.edu/resume/",
    description:
      "How a law school application résumé differs from a job résumé, what to include and how to format it.",
    evidence: ok("Résumé – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...GU,
    slug: "georgetown-law-school-resume",
    title: "Law School Résumé (Georgetown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["resumes"],
    url: "https://careercenter.georgetown.edu/major-career-guides/graduate-school-guide/graduate-school-law-school/law-school-resume/",
    description:
      "Georgetown's guide to presenting education, work, activities and skills on the résumé law schools request.",
    evidence: ok("Law School Resume | Cawley Career Education Center | Georgetown University"),
  },
  {
    ...KU,
    slug: "ku-resumes",
    title: "Résumés for Law School (University of Kansas)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["resumes"],
    url: "https://prelaw.ku.edu/resumes",
    description:
      "A pre-law office's résumé advice for law school applications, with links to the university's general résumé guides.",
    evidence: ok("Resumes | Jayhawk Pre-Law Advising"),
  },
  {
    ...BROWN,
    slug: "brown-transcripts-and-resumes",
    title: "Transcripts and Résumés (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["resumes", "lsac_cas"],
    url: "https://prelaw.brown.edu/apply/transcripts-and-resumes",
    description:
      "Brown's pre-law advising on sending transcripts to LSAC and preparing the application résumé.",
    evidence: ok("Transcripts and Resumes | Pre-Law Advising | Brown University"),
  },

  // ── Interviews ──────────────────────────────────────────────────────────
  {
    ...WISC,
    slug: "wisc-interviews",
    title: "Law School Interviews (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://prelaw.wisc.edu/interviews/",
    description:
      "Which kinds of law schools interview applicants (most do not, and many interviews are by invitation), how to prepare and how to follow up.",
    evidence: ok("Interviews – Center for Pre-Law Advising – UW–Madison"),
  },

  {
    organization: "Duke University, Pre-Law Advising",
    organizationType: "university",
    slug: "duke-prelaw-interviews",
    title: "Law School Interviews (Duke)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://advising.duke.edu/pre-law-advising/applying-law-school/interviews/",
    description:
      "Duke's pre-law advisors explain that most law schools do not interview, that those that do usually choose whom to invite, and how interviews are now held (mostly video). It includes a table of schools Duke students have applied to that interview, marked invite-only or opt-in.",
    evidence: ok("Interviews | Advising"),
  },
  {
    organization: "Harvard Law School, J.D. Admissions",
    organizationType: "university",
    slug: "harvard-law-interview",
    title: "Application Toolkit: Interview (Harvard Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://hls.harvard.edu/jdadmissions/apply-to-harvard-law-school/jdapplicants/application-toolkit/jdadmissions-interview/",
    description:
      "Harvard Law School's own description of its admissions interview, which every admitted applicant must complete and which is by invitation: format, length, how questions are prepared from the application, and links to its advice pages.",
    evidence: ok("Application Toolkit: Interview - Harvard Law School | Harvard Law School"),
  },
  {
    organization: "University of Chicago Law School, Admissions",
    organizationType: "university",
    slug: "uchicago-law-interviews",
    title: "Admissions Interviews (University of Chicago Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://www.law.uchicago.edu/interviews",
    description:
      "How the University of Chicago Law School's invitation-only interview program works: why the school interviews, when invitations go out after an initial review, and how scheduling works.",
    evidence: ok("Admissions Interviews | University of Chicago Law School"),
  },
  {
    organization: "Northwestern Pritzker School of Law, Admissions",
    organizationType: "university",
    slug: "northwestern-law-interview-program",
    title: "Interview Program (Northwestern Pritzker School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://www.law.northwestern.edu/admissions/applying/interview/",
    description:
      "Northwestern's optional admissions interview, which applicants choose in the application form and complete as a recorded online video interview. The page explains what the committee hopes to learn from it.",
    evidence: ok("Our Interview Program, Admissions: Northwestern Pritzker School of Law"),
  },
  {
    organization: "NYU School of Law, J.D. Admissions",
    organizationType: "university",
    slug: "nyu-law-waitlist-interview-faq",
    title: "Waitlist Interview Program FAQ (NYU School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://www.law.nyu.edu/jdadmissions/applicants/jdinterviewfaq",
    description:
      "NYU Law's answers about its optional online video interview, offered only to applicants on its active waitlist: who is invited, how it works and the time limit for completing it. An example of a school that interviews at the waitlist stage.",
    evidence: ok(
      "JD Waitlist Interview Program - Frequently Asked Questions (FAQs) | NYU School of Law",
    ),
  },
  {
    organization: "University of Wisconsin Law School, Admissions",
    organizationType: "university",
    slug: "uw-law-interview-questions",
    title: "Admissions Interview Questions (University of Wisconsin Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["interviews"],
    url: "https://www.law.wisc.edu/prospective/interviews/index.html",
    description:
      "The University of Wisconsin Law School publishes the question bank for its invitation-only admissions interviews; invited applicants are asked five questions from it. A rare chance to see a school's actual questions.",
    evidence: ok("Admissions Interview Questions | University of Wisconsin Law School"),
  },

  // ── Transfer admissions ───────────────────────────────────────────────
  {
    organization: "Harvard Law School, J.D. Admissions",
    organizationType: "university",
    slug: "harvard-law-transfer",
    title: "Transfer Applicants (Harvard Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://hls.harvard.edu/jdadmissions/apply-to-harvard-law-school/transfer-applicants/",
    description:
      "Harvard Law School's transfer admission rules for students finishing their first year elsewhere: who is eligible (one year of full-time study at an ABA-accredited U.S. school, and no more than one-third of the credits), when the application opens and closes, and when decisions arrive.",
    evidence: ok("Transfer Applicants - Harvard Law School | Harvard Law School"),
  },
  {
    organization: "NYU School of Law, J.D. Admissions",
    organizationType: "university",
    slug: "nyu-law-transfer",
    title: "Transfer and Visiting Student Admissions (NYU School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://www.law.nyu.edu/jdadmissions/applicants/transfersandnonmatriculants",
    description:
      "NYU Law's requirements for transfer and third-year visiting applicants: the credit range a completed first year must fall in, how many credits carry over, the summer filing window and the transcript and recommendation materials required.",
    evidence: ok(
      "Transfer and Nonmatriculant (Third-Year Visitor) Admissions Information | NYU School of Law",
    ),
  },
  {
    organization: "UC Berkeley School of Law, Admissions",
    organizationType: "university",
    slug: "berkeley-law-transfer",
    title: "Transfer and Visiting Student Applicants (Berkeley Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://www.law.berkeley.edu/admissions/jd/applying-for-jd-degree/for-transfer-special-status-applicants/",
    description:
      "Berkeley Law's transfer and visiting-student admissions, including its binding early decision and regular decision filing periods for transfers and the emphasis it places on first-year law school performance.",
    evidence: ok("Transfer & Visiting Student Applicants - UC Berkeley Law"),
  },
  {
    organization: "UCLA School of Law, Admissions",
    organizationType: "university",
    slug: "ucla-law-transfer",
    title: "Transfer Students (UCLA School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://law.ucla.edu/admissions/jd-admissions/transfer-students",
    description:
      "UCLA Law's transfer application: who may apply (students at another ABA-approved law school), the spring-to-summer filing window, why it accepts applications with fall-semester grades only, and how to apply through LSAC.",
    evidence: ok("Information for transfer students to UCLA Law | UCLA Law"),
  },
  {
    organization: "Duke University School of Law, Admissions",
    organizationType: "university",
    slug: "duke-law-transfer-visitor",
    title: "Transfer and Visitor Admissions (Duke Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://law.duke.edu/apply/transvis",
    description:
      "Duke Law's checklist for transfer and visiting applicants: the application, essays, CAS report, transcripts and two law-professor recommendations. It also notes that transfers receive at most one year of credit and are not eligible for Duke Law scholarships.",
    evidence: ok("Transfer/Visitor Admissions Information | Duke University School of Law"),
  },
  {
    organization: "University of Chicago Law School, Admissions",
    organizationType: "university",
    slug: "uchicago-law-transfer",
    title: "Transfer Students (University of Chicago Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://www.law.uchicago.edu/transfer",
    description:
      "How the University of Chicago Law School decides on transfer applications for the second and third years, chiefly on first-year law school performance and a law professor's recommendation, and how to apply through LSAC.",
    evidence: ok("Transfer Students | University of Chicago Law School"),
  },
  {
    organization: "Vanderbilt Law School, Admissions",
    organizationType: "university",
    slug: "vanderbilt-law-transfer-visiting",
    title: "Transfer and Visiting Students (Vanderbilt Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["transfer_admissions"],
    url: "https://law.vanderbilt.edu/jd-program/admissions/transfer-visiting-students/",
    description:
      "Vanderbilt's transfer FAQ answers questions applicants often overlook: how many credits transfer, why transferred grades are recorded as pass, how many semesters must be completed at the new school, and whether transfers can join journals.",
    evidence: ok("Transfer & Visiting Students - | Vanderbilt Law School | Vanderbilt University"),
  },

  // ── Character and fitness ───────────────────────────────────────────────
  {
    ...NCBE,
    slug: "ncbe-character-fitness",
    title: "Character and Fitness Investigations",
    resourceType: "official_guide",
    audience: "both",
    categories: ["character_fitness", "bar_admission"],
    url: "https://www.ncbex.org/character-fitness",
    description:
      "NCBE's explanation of the character and fitness review that bar admission authorities require, and the investigation services it provides to some jurisdictions.",
    evidence: ok("Character and Fitness for the Bar Exam | NCBE"),
  },
  {
    ...KU,
    slug: "ku-character-fitness",
    title: "Character and Fitness (University of Kansas)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["character_fitness"],
    url: "https://prelaw.ku.edu/character-fitness",
    description:
      "Why law school applications ask about criminal history, academic discipline and other conduct, and why complete, honest disclosure matters later at bar admission.",
    evidence: ok("Character & Fitness | Jayhawk Pre-Law Advising"),
  },
  {
    organization: "State Bar of California, Office of Admissions",
    organizationType: "bar_admission_authority",
    slug: "calbar-moral-character",
    title: "Moral Character Determination (California)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["character_fitness", "bar_admission"],
    url: "https://www.calbar.ca.gov/admissions/moral-character",
    description:
      "An example of a state's character review from the admitting authority itself: how California's moral character application works and what it covers.",
    evidence: ok("Moral Character | The State Bar of California"),
  },

  // ── Application fee waivers ─────────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-fee-waiver",
    title: "LSAC Fee Waivers",
    resourceType: "official_guide",
    audience: "both",
    categories: ["fee_waivers", "lsat", "lsac_cas"],
    url: "https://www.lsac.org/lsat/register-lsat/lsat-cas-fees/fee-waiver",
    description:
      "How to apply for LSAC's need-based fee waiver, which covers LSAT and CAS costs, the documentation required and when to apply. Some law schools also waive their own application fees; check each school.",
    evidence: ok("Apply for an LSAC Fee Waiver | The Law School Admission Council"),
  },
  {
    ...ETS,
    slug: "ets-gre-fees-fee-reduction",
    title: "GRE Fees and Fee Reduction Program",
    resourceType: "official_guide",
    audience: "both",
    categories: ["fee_waivers", "gre"],
    url: "https://www.ets.org/gre/test-takers/general-test/register/fees.html",
    description:
      "ETS's GRE fee table and its Fee Reduction Program for test takers who qualify, with how to request a voucher.",
    evidence: ok("GRE General Test Fees"),
  },

  {
    organization: "George Washington University, Pre-Law Advising",
    organizationType: "university",
    slug: "gwu-prelaw-fee-waivers",
    title: "Application Costs and Fee Waivers (George Washington University)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://prelaw.gwu.edu/application-costs-and-fee-waivers",
    description:
      "GW's pre-law advisors list the costs of applying (LSAT, CAS and school application fees) and explain how to request an LSAC fee waiver, what documents it needs and how long processing takes.",
    evidence: ok(
      "Application Costs and Fee Waivers | Pre-Law Advising | The George Washington University",
    ),
  },
  {
    organization: "Hunter College (CUNY), Pre-Law Advising",
    organizationType: "university",
    slug: "hunter-prelaw-fee-waivers",
    title: "Fee Waivers (Hunter College)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://www.hunter.cuny.edu/students/opportunities/pre-professional-programs/pre-law/applying-to-law-school/fee-waivers/",
    description:
      "Hunter College's short guide to the two kinds of waivers (LSAC's and each school's own), noting that many schools waive their fee even without an LSAC waiver and that an unsolicited waiver offer says nothing about the chance of admission.",
    evidence: ok("Pre-Law | Fee Waivers | Hunter College"),
  },
  {
    organization: "University of Massachusetts Amherst, SBS Pathways",
    organizationType: "university",
    slug: "umass-law-fee-waivers",
    title: "Law School Applications: Fee Waivers (UMass Amherst)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://sbspathways.umass.edu/resources/law-school-applications-fee-waivers/",
    description:
      "UMass Amherst's advising page on LSAC's need-based fee waiver: its two tiers, which test, report and prep costs each covers, and the steps a recipient must complete before registering for the LSAT or using CAS.",
    evidence: ok(
      "Law school applications: Fee waivers – SBS Pathways | University of Massachusetts Amherst SBS",
    ),
  },
  {
    organization: "UCLA School of Law, Admissions",
    organizationType: "university",
    slug: "ucla-law-fee-waiver",
    title: "J.D. Admissions Fee Waiver (UCLA School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://law.ucla.edu/admissions/jd-admissions/fee-waiver",
    description:
      "An example of one school's fee waiver policy: UCLA Law waives its fee for LSAC fee waiver recipients who send proof before applying, and also offers merit-based waivers to applicants it selects through LSAC's Candidate Referral Service.",
    evidence: ok("Fee waiver information for UCLA Law | UCLA Law"),
  },
  {
    organization: "University of Chicago Law School, Admissions",
    organizationType: "university",
    slug: "uchicago-law-fee-waivers",
    title: "Application Fee Waivers (University of Chicago Law School)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://www.law.uchicago.edu/feewaivers",
    description:
      "The University of Chicago Law School's eligibility list for application fee waivers, which include service programs such as Teach for America, the Peace Corps and AmeriCorps and military service, and the window in which requests are accepted.",
    evidence: ok("Application Fee Waivers | University of Chicago Law School"),
  },
  {
    organization: "Georgetown University Law Center, Admissions",
    organizationType: "university",
    slug: "georgetown-law-fee-waivers",
    title: "Application Fee Waivers (Georgetown Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://www.law.georgetown.edu/admissions-aid/jd-admissions/jd-application-process/application-fee-waivers-2/",
    description:
      "Georgetown Law's fee waiver rules and FAQ: service-based waivers (military, Teach For America, Peace Corps and others), why a waiver must be in hand before applying, and how long requests take.",
    evidence: ok("Application Fee Waivers | Georgetown Law"),
  },
  {
    organization: "University of Kansas School of Law, Admissions",
    organizationType: "university",
    slug: "ku-law-fee-waivers",
    title: "Fee Waivers (KU School of Law)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["fee_waivers"],
    url: "https://law.ku.edu/apply/fee-waivers",
    description:
      "KU Law's ways to have its application fee waived, including visiting or attending an open house and service in the military, Teach for America or the Peace Corps. Another example of a school's own waiver policy.",
    evidence: ok("Fee Waivers | KU School of Law"),
  },

  // ── Scholarships ────────────────────────────────────────────────────────
  {
    ...ACCESSLEX,
    slug: "accesslex-scholarship-databank",
    title: "AccessLex Scholarship Databank",
    resourceType: "official_tool",
    audience: "students",
    categories: ["scholarships"],
    url: "https://www.accesslex.org/databank",
    description:
      "A searchable database of outside scholarships for law students, kept by the nonprofit AccessLex Institute. Search it there; PreLaw Advisor does not copy it.",
    evidence: ok("Scholarship Databank | AccessLex"),
  },
  {
    ...FSA,
    slug: "studentaid-scholarships",
    title: "Finding and Applying for Scholarships",
    resourceType: "government_source",
    audience: "students",
    categories: ["scholarships", "financial_aid"],
    url: "https://studentaid.gov/understand-aid/types/scholarships",
    description:
      "The Department of Education's guidance on where scholarships come from, how to search for them safely and how they interact with other aid.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },

  {
    organization: "UC Berkeley School of Law, Financial Aid",
    organizationType: "university",
    slug: "berkeley-law-external-scholarships",
    title: "External Scholarships (Berkeley Law)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["scholarships"],
    url: "https://www.law.berkeley.edu/admissions/financial-aid/jd-financial-aid/jd-scholarships/external-scholarships/",
    description:
      "Berkeley Law's financial aid office points law students to outside scholarship databases, including ones that list awards open to students without proof of U.S. citizenship.",
    evidence: ok("External Scholarships - UC Berkeley Law"),
  },
  {
    organization: "Yale Law School, Financial Aid",
    organizationType: "university",
    slug: "yale-law-outside-scholarships",
    title: "Outside Scholarships (Yale Law School)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["scholarships"],
    url: "https://law.yale.edu/admissions/cost-financial-aid/financial-aid-forms-resources/outside-scholarships",
    description:
      "Yale Law School's short list of outside scholarship search tools that its financial aid office points students to.",
    evidence: ok("Outside Scholarships | Yale Law School"),
  },
  {
    organization: "NAPABA Law Foundation",
    organizationType: "nonprofit",
    slug: "napaba-law-foundation-scholarships",
    title: "NAPABA Law Foundation Scholarships",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["scholarships"],
    url: "https://www.napabalawfoundation.org/scholarships",
    description:
      "Scholarships for law students from the foundation of the National Asian Pacific American Bar Association. The page showed the application as closed when checked; look there for the next cycle.",
    evidence: ok("Scholarships — NAPABA Law Foundation"),
  },
  {
    organization: "Federal Trade Commission, Consumer Advice",
    organizationType: "federal_government",
    slug: "ftc-scholarship-scams",
    title: "How To Avoid Scholarship and Financial Aid Scams",
    resourceType: "government_source",
    audience: "both",
    categories: ["scholarships", "financial_aid"],
    url: "https://consumer.ftc.gov/articles/how-avoid-scholarship-and-financial-aid-scams",
    description:
      "The FTC's guide to spotting scholarship and financial aid scams: offers that ask for a fee or personal information, pressure-sales seminars, and what to do if you paid a scammer.",
    evidence: ok("How To Avoid Scholarship and Financial Aid Scams | Consumer Advice"),
  },

  // ── Financial aid and loans ─────────────────────────────────────────────
  {
    ...FSA,
    slug: "studentaid-home",
    title: "Federal Student Aid",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/",
    description:
      "The U.S. Department of Education's official site for federal student aid: the FAFSA, federal loans, repayment and forgiveness programs.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-fafsa",
    title: "The FAFSA",
    resourceType: "official_tool",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/h/apply-for-aid/fafsa",
    description:
      "Where to complete the Free Application for Federal Student Aid, which law schools use for federal loans and often for their own need-based aid.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-big-updates",
    title: "Recent Changes to Federal Student Aid",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/announcements-events/big-updates",
    description:
      "The Department of Education's summary of recent legal changes to federal loans and repayment. Read it before relying on older advice about graduate borrowing.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-direct-loans",
    title: "Direct Subsidized and Unsubsidized Loans",
    resourceType: "government_source",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/understand-aid/types/loans/subsidized-unsubsidized",
    description:
      "Eligibility, limits and terms for Direct Loans, as published by the Department of Education. Graduate and professional students receive unsubsidized loans only.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-interest-rates",
    title: "Federal Loan Interest Rates and Fees",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/understand-aid/types/loans/interest-rates",
    description:
      "Current interest rates and origination fees for federal student loans, set each year for loans first disbursed in that period.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-repayment-plans",
    title: "Federal Loan Repayment Plans",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/manage-loans/repayment/plans",
    description: "The repayment plans available for federal student loans and how each one works.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-loan-simulator",
    title: "Loan Simulator",
    resourceType: "official_tool",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://studentaid.gov/loan-simulator/",
    description:
      "The Department of Education's calculator for estimating federal loan payments under different repayment plans.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-pslf",
    title: "Public Service Loan Forgiveness (PSLF)",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid", "legal_careers"],
    url: "https://studentaid.gov/manage-loans/forgiveness-cancellation/public-service",
    description:
      "The official description of PSLF: qualifying employers (government and many nonprofits), qualifying payments and how to certify employment. Relevant to public interest and government legal careers.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    ...FSA,
    slug: "studentaid-avoid-scams",
    title: "Avoiding Student Aid Scams",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid", "scholarships"],
    url: "https://studentaid.gov/resources/scams",
    description:
      "How to recognize scholarship, aid and loan-relief scams, from the Department of Education.",
    evidence: blocked("robots", STUDENTAID_BASIS),
  },
  {
    organization: "Consumer Financial Protection Bureau",
    organizationType: "federal_government",
    slug: "cfpb-student-loans",
    title: "Student Loans (CFPB)",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://www.consumerfinance.gov/consumer-tools/student-loans/",
    description:
      "The CFPB's consumer guidance on student loans, including private loans, comparing offers and handling servicer problems.",
    evidence: ok("Student loans | Consumer Financial Protection Bureau"),
  },
  {
    organization: "Internal Revenue Service",
    organizationType: "federal_government",
    slug: "irs-student-loan-interest-deduction",
    title: "Student Loan Interest Deduction (IRS Topic 456)",
    resourceType: "government_source",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://www.irs.gov/taxtopics/tc456",
    description:
      "The IRS explanation of who may deduct student loan interest and the limits that apply.",
    evidence: ok("Topic no. 456, Student loan interest deduction | Internal Revenue Service"),
  },
  {
    ...LSAC,
    slug: "lsac-paying-for-law-school",
    title: "Paying for Law School",
    resourceType: "official_guide",
    audience: "both",
    categories: ["financial_aid", "scholarships"],
    url: "https://www.lsac.org/choosing-law-school/paying-law-school",
    description:
      "LSAC's overview of financing a law degree: eligibility for aid, kinds of aid, applying and managing debt.",
    evidence: ok("How To Pay For Law School | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-financial-aid-options",
    title: "Financial Aid Options for Law School",
    resourceType: "official_guide",
    audience: "students",
    categories: ["financial_aid", "scholarships"],
    url: "https://www.lsac.org/choosing-law-school/paying-law-school/financial-aid-options",
    description:
      "The main kinds of law school aid (grants and scholarships, loans, work and service programs) and how they differ.",
    evidence: ok("Financial Aid Options For Law School | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-student-loan-debt-resources",
    title: "Student Loan and Debt Resources",
    resourceType: "official_guide",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://www.lsac.org/choosing-law-school/paying-law-school/student-loan-debt-resources",
    description: "LSAC's collection of links on managing student debt and repayment.",
    evidence: ok("Law Student Loan & Debt Resources | LSAC"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-aspiring-law-students",
    title: "AccessLex for Aspiring Law Students",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["financial_aid", "law_school_admissions"],
    url: "https://www.accesslex.org/aspiring-law-students",
    description:
      "Free articles, webinars and tools from AccessLex for people considering law school, focused on paying for it wisely.",
    evidence: ok("Aspiring Law Students | AccessLex"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-max-pre-law",
    title: "MAX Pre-Law",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://www.accesslex.org/max-pre-law",
    description:
      "AccessLex's free online financial education program for aspiring law students: lessons, worksheets, webinars and one-on-one financial coaching.",
    evidence: ok("MAX Pre-Law | AccessLex"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-paying-for-law-school",
    title: "Paying for Law School (AccessLex)",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://www.accesslex.org/tools-and-resources/paying-law-school",
    description:
      "AccessLex's guide to the costs of law school and the ways students pay for it, including federal and private loans.",
    evidence: ok("Paying for Law School | AccessLex"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-student-loan-calculator",
    title: "AccessLex Student Loan Calculator",
    resourceType: "official_tool",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://www.accesslex.org/tools-and-resources/student-loan-calculator",
    description:
      "A calculator for estimating what law school borrowing could cost over time. Its results are estimates, not loan terms.",
    evidence: ok("Student Loan Calculator | AccessLex"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-residency-requirements",
    title: "In-State Tuition Residency Requirements",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["financial_aid"],
    url: "https://www.accesslex.org/in-state-tuition-residency-requirements",
    description:
      "AccessLex's state-by-state pointers on how public law schools decide in-state residency for tuition. Each school's own rules govern.",
    evidence: ok("In-State Tuition Residency Requirements | AccessLex"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-road-to-zero",
    title: "The Road to Zero: Student Loan Repayment",
    resourceType: "nonprofit_program",
    audience: "both",
    categories: ["financial_aid"],
    url: "https://www.accesslex.org/tools-and-resources/road-zero-strategic-approach-student-loan-repayment",
    description:
      "An AccessLex guide to planning student loan repayment strategically after law school.",
    evidence: ok("The Road to Zero: A Strategic Approach to Student Loan Repayment | AccessLex"),
  },
  {
    organization: "Equal Justice Works",
    organizationType: "nonprofit",
    slug: "ejw-student-debt-resources",
    title: "Student Debt Resources (Equal Justice Works)",
    resourceType: "nonprofit_program",
    audience: "both",
    categories: ["financial_aid", "legal_careers"],
    url: "https://www.equaljusticeworks.org/law-students/student-debt-resources/",
    description:
      "Equal Justice Works' resources on managing law school debt in public interest careers, including loan forgiveness programs.",
    evidence: ok("Take Control Of Your Financial Future - Equal Justice Works"),
  },
  {
    ...WISC,
    slug: "wisc-financing-law-school",
    title: "Financing Law School (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["financial_aid", "scholarships"],
    url: "https://prelaw.wisc.edu/financing-law-school/",
    description:
      "A pre-law office's overview of comparing aid offers, scholarships and loans across law schools.",
    evidence: ok("Financing Law School – Center for Pre-Law Advising – UW–Madison"),
  },

  // ── Legal experience ────────────────────────────────────────────────────
  {
    organization: "U.S. Attorney's Office, Southern District of New York",
    organizationType: "federal_government",
    slug: "usao-sdny-undergraduate-internships",
    title: "Undergraduate Internships (U.S. Attorney, S.D.N.Y.)",
    resourceType: "government_source",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://www.justice.gov/usao-sdny/undergraduate-internships",
    description:
      "Unpaid internships for current college students in a federal prosecutor's office, offered in the spring, summer and fall.",
    evidence: ok("Southern District of New York | Undergraduate Internships"),
  },
  {
    organization: "U.S. Attorney's Office, District of Columbia",
    organizationType: "federal_government",
    slug: "usao-dc-student-volunteer-interns",
    title: "Student Volunteer Intern Positions (U.S. Attorney, D.C.)",
    resourceType: "government_source",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://www.justice.gov/usao-dc/student-volunteer-intern-positions",
    description:
      "Unpaid fall, spring and summer internships open to undergraduate, graduate and law students in the U.S. Attorney's Office for the District of Columbia.",
    evidence: ok("District of Columbia | Student Volunteer Intern Positions"),
  },
  {
    organization: "Supreme Court of the United States",
    organizationType: "court",
    slug: "scotus-internship-program",
    title: "Supreme Court Internship Program",
    resourceType: "government_source",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://www.supremecourt.gov/jobs/internship/internshipprogram.aspx",
    description:
      "The Court's internship program, which gives students exposure to the Court's institutional work. Interns do not work on pending cases; see the page for eligibility and timing.",
    evidence: ok("Supreme Court Internship Program"),
  },
  {
    organization: "Council on Legal Education Opportunity (CLEO)",
    organizationType: "nonprofit",
    slug: "cleo",
    title: "Council on Legal Education Opportunity (CLEO)",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["legal_experience", "law_school_admissions"],
    url: "https://cleoinc.org/",
    description:
      "A national nonprofit, founded in 1968, that runs pre-law programs, including a summer institute, to help aspiring lawyers from all backgrounds reach and succeed in law school.",
    evidence: ok(
      "CLEO Inc. Pre-Law Programs, Law school Admissions, LSAT Prep Courses - CLEO, Inc.",
    ),
  },
  {
    organization: "Sponsors for Educational Opportunity (SEO)",
    organizationType: "nonprofit",
    slug: "seo-law",
    title: "SEO Law",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://www.seo-usa.org/law/",
    description:
      "A nonprofit's programs for aspiring law students, including the SEO Law Fellowship, offering education, career development and internship opportunities.",
    evidence: ok("SEO Law - Home - SEO"),
  },
  {
    organization: "Just The Beginning – A Pipeline Organization",
    organizationType: "nonprofit",
    slug: "just-the-beginning",
    title: "Just The Beginning – A Pipeline Organization",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://www.jtb.org/",
    description:
      "A nonprofit that runs free school-year and summer programs introducing students to the legal profession, including judicial internship programs.",
    evidence: ok(
      "Just The Beginning - A Pipeline Organization | Inspire Legal Careers—Get Involved Now",
    ),
  },
  {
    ...LSAC,
    slug: "lsac-plus-guided-journey",
    title: "Plus, Guided Journey",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["legal_experience", "undergraduate_preparation"],
    url: "https://www.lsac.org/discover-law/access-and-community-law-school/plus-program",
    description:
      "LSAC's program that guides aspiring law students through preparation for law school, with an annual application cycle shown on the page.",
    evidence: ok("Plus, Guided Journey | The Law School Admission Council"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-diversity-pathway-directory",
    title: "Diversity Pathway Program Directory",
    resourceType: "directory",
    audience: "both",
    categories: ["legal_experience", "law_school_admissions"],
    url: "https://www.accesslex.org/accesslex-diversity-pathway-program-directory",
    description:
      "AccessLex's directory of pipeline and pathway programs that help students prepare for law school.",
    evidence: ok("Diversity Pathway Directory | AccessLex"),
  },
  {
    organization: "American Mock Trial Association",
    organizationType: "professional_association",
    slug: "american-mock-trial-association",
    title: "American Mock Trial Association",
    resourceType: "professional_organization",
    audience: "students",
    categories: ["legal_experience", "undergraduate_preparation"],
    url: "https://collegemocktrial.org/",
    description:
      "The governing body for intercollegiate mock trial in the United States, where undergraduates argue simulated trials as attorneys and witnesses.",
    evidence: ok("American Mock Trial Association"),
  },
  {
    ...WISC,
    slug: "wisc-gain-experience",
    title: "Gaining Legal Experience (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://prelaw.wisc.edu/preparing-for-law-school/gain-experience/",
    description:
      "Ways undergraduates can explore law before applying: internships, volunteering, shadowing and work experience.",
    evidence: ok("Gain Experience – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...KU,
    slug: "ku-internships",
    title: "Internships and Exposure to Law (University of Kansas)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["legal_experience"],
    url: "https://prelaw.ku.edu/internships",
    description:
      "A pre-law office's suggestions for finding law-related internships and other exposure to legal work as an undergraduate.",
    evidence: ok("Internships & Getting Exposure to Law | Jayhawk Pre-Law Advising"),
  },
  {
    ...BROWN,
    slug: "brown-extracurricular-experiences",
    title: "Extracurricular Experiences (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["legal_experience", "undergraduate_preparation"],
    url: "https://prelaw.brown.edu/prepare/extracurricular-experiences",
    description:
      "How activities and work during college can build the skills law schools value, without a required checklist.",
    evidence: ok("Extracurricular Experiences | Pre-Law Advising | Brown University"),
  },
  {
    ...BLS,
    slug: "bls-paralegals",
    title: "Paralegals and Legal Assistants (Occupational Outlook Handbook)",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_experience", "legal_careers"],
    url: "https://www.bls.gov/ooh/legal/paralegals-and-legal-assistants.htm",
    description:
      "BLS's profile of paralegal work, a common way to gain legal experience before law school: duties, training, pay and outlook.",
    evidence: ok(
      "Paralegals and Legal Assistants : Occupational Outlook Handbook: : U.S. Bureau of Labor Statistics",
    ),
  },

  // ── Undergraduate preparation ───────────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-discover-law",
    title: "Discover Law",
    resourceType: "official_guide",
    audience: "both",
    categories: ["undergraduate_preparation"],
    url: "https://www.lsac.org/discover-law",
    description:
      "LSAC's introduction to legal education for people still deciding: what law school is like, the kinds of programs and how to prepare.",
    evidence: ok("Discover Law | The Law School Admission Council | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-how-to-prepare",
    title: "How to Prepare for Law School",
    resourceType: "official_guide",
    audience: "students",
    categories: ["undergraduate_preparation"],
    url: "https://www.lsac.org/discover-law/how-prepare-law-school",
    description:
      "LSAC's advice on undergraduate preparation: there is no required major, and reading, writing and analytical skills matter more than any particular course list.",
    evidence: ok("How to Prepare for Law School | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-free-resources",
    title: "Free Resources for Aspiring Law Students",
    resourceType: "official_guide",
    audience: "both",
    categories: ["undergraduate_preparation", "law_school_admissions"],
    url: "https://www.lsac.org/discover-law/how-prepare-law-school/free-resources-aspiring-law-students",
    description:
      "LSAC's list of no-cost tools and content for people considering law school, from test practice to application guidance.",
    evidence: ok("Free Resources for Aspiring Law Students | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-what-to-expect",
    title: "What to Expect in Law School",
    resourceType: "official_guide",
    audience: "students",
    categories: ["undergraduate_preparation"],
    url: "https://www.lsac.org/discover-law/what-you-can-expect-your-law-school-experience",
    description:
      "What the first year and the rest of law school typically involve: the case method, workload and how students are evaluated.",
    evidence: ok("What To Expect in Law School | The Law School Admission Council"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-thinking-about-law-school",
    title: "Thinking About Law School?",
    resourceType: "nonprofit_program",
    audience: "students",
    categories: ["undergraduate_preparation", "financial_aid"],
    url: "https://www.accesslex.org/thinking-about-law-school",
    description:
      "AccessLex's questions to work through before committing to law school, including cost and career goals.",
    evidence: ok("Thinking About Law School? | AccessLex"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-preparing-for-law-school",
    title: "Preparing for Law School (ABA)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["undergraduate_preparation"],
    url: "https://www.americanbar.org/groups/legal_education/resources/pre_law/",
    description:
      "The ABA Section's pre-law statement on the skills, values and experiences that prepare students for legal education. It recommends no particular major.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    ...WISC,
    slug: "wisc-majors-coursework",
    title: "Majors and Coursework (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["undergraduate_preparation"],
    url: "https://prelaw.wisc.edu/preparing-for-law-school/majorcoursework/",
    description:
      "A pre-law office explains that law schools admit students from every major and suggests choosing courses that build writing and analysis.",
    evidence: ok("Majors & Coursework – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...BROWN,
    slug: "brown-courses-and-skills",
    title: "Courses and Skills (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["undergraduate_preparation"],
    url: "https://prelaw.brown.edu/prepare/courses-and-skills",
    description:
      "Brown's pre-law advising on the skills that matter for law school and courses that develop them.",
    evidence: ok("Courses and Skills | Pre-Law Advising | Brown University"),
  },
  {
    ...WISC,
    slug: "wisc-gap-years",
    title: "Gap Years and Time Off (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["undergraduate_preparation", "law_school_admissions"],
    url: "https://prelaw.wisc.edu/preparing-for-law-school/time-off/",
    description:
      "Why many applicants work before law school and how to use time between college and law school.",
    evidence: ok("Gap Years/Time Off – Center for Pre-Law Advising – UW–Madison"),
  },
  {
    ...USCOURTS,
    slug: "uscourts-educational-resources",
    title: "Federal Courts Educational Resources",
    resourceType: "government_source",
    audience: "both",
    categories: ["undergraduate_preparation"],
    url: "https://www.uscourts.gov/about-federal-courts/educational-resources",
    description:
      "The federal judiciary's learning materials about how courts work, including landmark cases and courtroom activities.",
    evidence: ok("Educational Resources"),
  },
  {
    ...USCOURTS,
    slug: "uscourts-court-role-structure",
    title: "Court Role and Structure",
    resourceType: "government_source",
    audience: "students",
    categories: ["undergraduate_preparation"],
    url: "https://www.uscourts.gov/about-federal-courts/court-role-and-structure",
    description:
      "A plain explanation of how the federal court system is organized, from district courts to the Supreme Court.",
    evidence: ok("Court Role and Structure"),
  },
  {
    organization: "Legal Information Institute, Cornell Law School",
    organizationType: "university",
    slug: "cornell-lii",
    title: "Legal Information Institute (Cornell)",
    resourceType: "university_guide",
    audience: "both",
    categories: ["undergraduate_preparation"],
    url: "https://www.law.cornell.edu/",
    description:
      "A free, nonprofit collection of U.S. primary law (the Constitution, federal statutes and regulations, Supreme Court opinions) and a plain-language legal encyclopedia.",
    evidence: blocked("robots"),
  },

  // ── Legal careers ───────────────────────────────────────────────────────
  {
    ...BLS,
    slug: "bls-lawyers",
    title: "Lawyers (Occupational Outlook Handbook)",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.bls.gov/ooh/legal/lawyers.htm",
    description:
      "BLS's profile of the lawyer occupation: what lawyers do, work settings, required education and licensing, pay and projected employment.",
    evidence: ok("Lawyers : Occupational Outlook Handbook: : U.S. Bureau of Labor Statistics"),
  },
  {
    ...BLS,
    slug: "bls-judges",
    title: "Judges and Hearing Officers (Occupational Outlook Handbook)",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.bls.gov/ooh/legal/judges-and-hearing-officers.htm",
    description:
      "BLS's profile of judges, magistrates and administrative hearing officers: duties, paths into the role and pay.",
    evidence: ok(
      "Judges and Hearing Officers : Occupational Outlook Handbook: : U.S. Bureau of Labor Statistics",
    ),
  },
  {
    organization: "O*NET OnLine (U.S. Department of Labor)",
    organizationType: "federal_government",
    slug: "onet-lawyers",
    title: "Lawyers (O*NET OnLine)",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.onetonline.org/link/summary/23-1011.00",
    description:
      "The Department of Labor's detailed occupation profile for lawyers: tasks, skills, knowledge areas and work context.",
    evidence: ok("23-1011.00 - Lawyers"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-employment-outcomes",
    title: "ABA Employment Outcomes Data",
    resourceType: "data_disclosure",
    audience: "both",
    categories: ["legal_careers", "law_school_admissions"],
    url: "https://www.abarequireddisclosures.org/employmentOutcomes",
    description:
      "Each ABA-approved school's employment summary for recent graduates, by job type and employer type, reported under ABA rules.",
    evidence: ok("Standard509Disclosure"),
  },
  {
    ...DOJ,
    slug: "doj-legal-careers",
    title: "Legal Careers at the Department of Justice",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.justice.gov/legal-careers",
    description:
      "The Justice Department's hub for attorney and law student opportunities across its components and U.S. Attorneys' offices.",
    evidence: ok("Legal Careers | Legal Careers"),
  },
  {
    ...DOJ,
    slug: "doj-law-students",
    title: "DOJ Opportunities for Law Students",
    resourceType: "government_source",
    audience: "students",
    categories: ["legal_careers", "legal_experience"],
    url: "https://www.justice.gov/legal-careers/law-students",
    description:
      "Paid and volunteer internship programs the Justice Department offers to students once they are in law school.",
    evidence: ok("Legal Careers | Law Students"),
  },
  {
    ...DOJ,
    slug: "doj-entry-level-attorneys",
    title: "DOJ Entry-Level Attorneys (Honors Program)",
    resourceType: "government_source",
    audience: "students",
    categories: ["legal_careers"],
    url: "https://www.justice.gov/legal-careers/entry-level-attorneys",
    description:
      "How graduating law students and judicial law clerks join the Justice Department, chiefly through the Attorney General's Honors Program.",
    evidence: ok("Legal Careers | Entry-Level Attorneys"),
  },
  {
    ...DOJ,
    slug: "doj-practice-areas",
    title: "DOJ Practice Areas",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.justice.gov/legal-careers/justice-practice-areas",
    description:
      "The range of areas of law Justice Department attorneys work in, from civil rights to national security.",
    evidence: ok("Legal Careers | Wide Range of Practice Areas"),
  },
  {
    ...USCOURTS,
    slug: "uscourts-careers",
    title: "Careers in the Federal Judiciary",
    resourceType: "government_source",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.uscourts.gov/careers",
    description:
      "Jobs across the federal courts, including judicial clerkships, staff attorney roles and court administration.",
    evidence: ok("Careers"),
  },
  {
    ...USCOURTS,
    slug: "oscar-clerkships",
    title: "OSCAR: Federal Clerkship Applications",
    resourceType: "official_tool",
    audience: "students",
    categories: ["legal_careers"],
    url: "https://oscar.uscourts.gov/",
    description:
      "The federal judiciary's online system through which law students and graduates apply for judicial clerkships and staff attorney positions.",
    evidence: ok("Home - OSCAR"),
  },
  {
    ...LSAC,
    slug: "lsac-fields-of-law",
    title: "Fields of Law",
    resourceType: "official_guide",
    audience: "both",
    categories: ["legal_careers", "undergraduate_preparation"],
    url: "https://www.lsac.org/discover-law/types-law-programs/fields-law",
    description:
      "LSAC's introduction to areas of law lawyers practice in. Law school has no majors; students explore areas through electives, clinics and experience.",
    evidence: ok("Fields of Law to Study | The Law School Admission Council"),
  },
  {
    organization: "Legal Services Corporation",
    organizationType: "nonprofit",
    slug: "lsc-what-are-legal-services",
    title: "What Are Legal Services? (LSC)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.lsc.gov/about-lsc/what-are-legal-services",
    description:
      "The Legal Services Corporation, an independent nonprofit established by Congress, explains civil legal aid and the organizations it funds.",
    evidence: ok(
      "What are Legal Services? | LSC - Legal Services Corporation: America's Partner for Equal Justice",
    ),
  },
  {
    organization: "Equal Justice Works",
    organizationType: "nonprofit",
    slug: "equal-justice-works",
    title: "Equal Justice Works",
    resourceType: "nonprofit_program",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.equaljusticeworks.org/",
    description:
      "A nonprofit that funds public interest legal fellowships and supports law students and lawyers pursuing public service careers.",
    evidence: ok("Equal Justice Works"),
  },
  {
    organization: "National Legal Aid & Defender Association",
    organizationType: "professional_association",
    slug: "nlada",
    title: "National Legal Aid & Defender Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.nlada.org/",
    description:
      "The national association of civil legal aid and public defense organizations, with information about careers in both.",
    evidence: ok("Home | National Legal Aid & Defender Association"),
  },
  {
    organization: "National District Attorneys Association",
    organizationType: "professional_association",
    slug: "ndaa",
    title: "National District Attorneys Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.ndaa.org/",
    description:
      "The national association of state and local prosecutors, offering training and information about prosecution careers.",
    evidence: ok("National District Attorneys Association | NDAA"),
  },
  {
    organization: "NALP",
    organizationType: "professional_association",
    slug: "nalp",
    title: "NALP (Association for Legal Career Professionals)",
    resourceType: "professional_organization",
    audience: "advisors",
    categories: ["legal_careers", "prelaw_advising"],
    url: "https://www.nalp.org/",
    description:
      "The association of law school career offices and legal employers that publishes national research on law graduate employment and salaries.",
    evidence: blocked("http_403"),
  },
  {
    organization: "NALP",
    organizationType: "professional_association",
    slug: "psjd",
    title: "PSJD: Public Service Jobs Directory",
    resourceType: "directory",
    audience: "students",
    categories: ["legal_careers", "legal_experience"],
    url: "https://www.psjd.org/",
    description:
      "NALP's directory of public interest and government legal jobs, fellowships and internships, used mainly by law students and lawyers.",
    evidence: blocked("http_403"),
  },
  {
    organization: "National Bar Association",
    organizationType: "professional_association",
    slug: "national-bar-association",
    title: "National Bar Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://nationalbar.org/",
    description: "A national association of Black lawyers, judges and law students.",
    evidence: ok("National Bar Association"),
  },
  {
    organization: "Hispanic National Bar Association",
    organizationType: "professional_association",
    slug: "hnba",
    title: "Hispanic National Bar Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://hnba.com/",
    description:
      "A national association of Hispanic attorneys, judges, law professors and law students.",
    evidence: blocked("http_403"),
  },
  {
    organization: "National Asian Pacific American Bar Association",
    organizationType: "professional_association",
    slug: "napaba",
    title: "National Asian Pacific American Bar Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.napaba.org/",
    description:
      "The national association of Asian Pacific American attorneys, judges, law professors and law students.",
    evidence: blocked("http_403"),
  },
  {
    organization: "National Native American Bar Association",
    organizationType: "professional_association",
    slug: "nnaba",
    title: "National Native American Bar Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.nativeamericanbar.org/",
    description:
      "The national association of Native American attorneys, judges, law professors and law students.",
    evidence: ok(
      "National Native American Bar Association | National Native American Bar Association",
    ),
  },
  {
    organization: "National Association of Women Lawyers",
    organizationType: "professional_association",
    slug: "nawl",
    title: "National Association of Women Lawyers",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.nawl.org/",
    description:
      "A national association working to advance women in the legal profession, founded in 1899.",
    evidence: ok("Home"),
  },
  {
    organization: "Federal Bar Association",
    organizationType: "professional_association",
    slug: "federal-bar-association",
    title: "Federal Bar Association",
    resourceType: "professional_organization",
    audience: "both",
    categories: ["legal_careers"],
    url: "https://www.fedbar.org/",
    description:
      "The professional association for lawyers and judges in federal practice, with law student membership.",
    evidence: ok("Federal Bar Association – Serving the Federal Legal Community"),
  },
  {
    organization: "American Bar Association",
    organizationType: "professional_association",
    slug: "aba-law-student-division",
    title: "ABA Law Student Division",
    resourceType: "professional_organization",
    audience: "students",
    categories: ["legal_careers"],
    url: "https://www.americanbar.org/groups/law_students/",
    description:
      "The ABA's membership group for law students, with career resources, competitions and publications.",
    evidence: blocked("http_403", ABA_BASIS),
  },

  // ── Bar admission ───────────────────────────────────────────────────────
  {
    ...NCBE,
    slug: "ncbe-jurisdictions",
    title: "Bar Admission Jurisdictions (NCBE)",
    resourceType: "directory",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/jurisdictions",
    description:
      "NCBE's directory of the 56 U.S. jurisdictions, each with its admitting authority's contact details and the exams it uses. PreLaw Advisor's bar admission pages are built from it.",
    evidence: ok("Bar Exam Requirements | Bar Exam Admission | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-comprehensive-guide",
    title: "Comprehensive Guide to Bar Admission Requirements",
    resourceType: "rules_and_standards",
    audience: "both",
    categories: ["bar_admission", "character_fitness"],
    url: "https://reports.ncbex.org/",
    description:
      "The NCBE and ABA guide comparing every jurisdiction's admission rules: education requirements, exams, character and fitness, and admission of foreign-educated applicants.",
    evidence: ok("NCBE Comprehensive Guide to Bar Admission Requirements"),
  },
  {
    ...NCBE,
    slug: "ncbe-nextgen",
    title: "NextGen Bar Exam",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/nextgen",
    description:
      "NCBE's information on the NextGen bar exam: what it tests, its format and the transition from the current exam.",
    evidence: ok("NextGen Bar Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-nextgen-adoption",
    title: "NextGen UBE Adoption by Jurisdiction",
    resourceType: "data_disclosure",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/nextgen/nextgen-ube-scores-score-portability/nextgen-ube-adoption-jurisdiction",
    description:
      "NCBE's table of which jurisdictions have adopted the NextGen exam and when their first administration is scheduled.",
    evidence: ok("NextGen UBE Adoption by Jurisdiction | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-ube",
    title: "Uniform Bar Examination (UBE)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/ube",
    description:
      "How the Uniform Bar Examination works, which jurisdictions use it and how scores can transfer between them.",
    evidence: ok("UBE States | UBE Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mbe",
    title: "Multistate Bar Examination (MBE)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mbe",
    description:
      "The multiple-choice component of most current bar exams: subjects, format and scoring.",
    evidence: ok("MBE Bar Exam | Multi State Bar Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mee",
    title: "Multistate Essay Examination (MEE)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mee",
    description:
      "The essay component used by many jurisdictions: subjects tested and how it is graded.",
    evidence: ok("MEE Bar Exam | MEE Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mpt",
    title: "Multistate Performance Test (MPT)",
    resourceType: "official_guide",
    audience: "students",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mpt",
    description:
      "The skills-based component that asks examinees to complete a realistic lawyering task.",
    evidence: ok("MPT Bar Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mpre",
    title: "About the MPRE",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mpre/about-mpre",
    description:
      "The professional responsibility exam required for admission in almost every U.S. jurisdiction, usually taken during law school.",
    evidence: ok("About the MPRE Exam | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mpre-registration",
    title: "MPRE Registration",
    resourceType: "official_guide",
    audience: "students",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mpre/registering-mpre",
    description: "How and when to register for the MPRE, and testing options.",
    evidence: ok("MPRE Exam Registration | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-mpre-scores",
    title: "MPRE Scores",
    resourceType: "official_guide",
    audience: "students",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/exams/mpre/mpre-scores",
    description:
      "How MPRE scores are reported and transferred. Each jurisdiction sets its own passing score.",
    evidence: ok("MPRE Bar Exam Scores | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-bar-pass-rates",
    title: "Bar Exam Pass Rates by Jurisdiction",
    resourceType: "data_disclosure",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ncbex.org/jurisdictions/bar-pass-rates-jurisdiction",
    description: "NCBE's figures on recent bar exam pass rates in each jurisdiction.",
    evidence: ok("Bar Exam Results | Passing Bar Exam Score by State | NCBE"),
  },
  {
    ...NCBE,
    slug: "ncbe-statistics-research",
    title: "Bar Admission Statistics and Research",
    resourceType: "data_disclosure",
    audience: "advisors",
    categories: ["bar_admission", "prelaw_advising"],
    url: "https://www.ncbex.org/statistics-research",
    description: "NCBE's annual bar admission statistics and research publications.",
    evidence: ok("Bar Exam Statistics | Bar Admissions Statistics | NCBE"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-bar-passage-outcomes",
    title: "ABA Bar Passage Outcomes Data",
    resourceType: "data_disclosure",
    audience: "both",
    categories: ["bar_admission", "law_school_admissions"],
    url: "https://www.abarequireddisclosures.org/barPassageOutcomes",
    description:
      "Each ABA-approved school's first-time and ultimate bar passage reports, as required by ABA rules.",
    evidence: ok("Standard509Disclosure"),
  },
  {
    ...ABA_SECTION,
    slug: "aba-bar-admissions-overview",
    title: "Bar Admissions Basic Overview (ABA)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.americanbar.org/groups/legal_education/resources/bar_admissions/basic_overview/",
    description:
      "The ABA Section's introduction to how lawyers are licensed by each state's highest court and admitting authority.",
    evidence: blocked("http_403", ABA_BASIS),
  },
  {
    organization: "State Bar of California, Office of Admissions",
    organizationType: "bar_admission_authority",
    slug: "calbar-admissions",
    title: "California Bar Admissions",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.calbar.ca.gov/admissions",
    description:
      "California's admitting authority: registration, exams, moral character and its requirements for law students.",
    evidence: ok("Admissions | The State Bar of California"),
  },
  {
    organization: "State Bar of California, Office of Admissions",
    organizationType: "bar_admission_authority",
    slug: "calbar-law-schools-directory",
    title: "California Law Schools Directory",
    resourceType: "directory",
    audience: "both",
    categories: ["bar_admission", "law_school_admissions"],
    url: "https://www.calbar.ca.gov/admissions/law-schools/law-schools-directory",
    description:
      "The State Bar of California's directory of law schools by their California status. Some California-accredited or registered schools are not ABA-approved, which affects where graduates may seek admission.",
    evidence: ok("Law Schools Directory | The State Bar of California"),
  },
  {
    organization: "New York State Board of Law Examiners",
    organizationType: "bar_admission_authority",
    slug: "ny-bole",
    title: "New York State Board of Law Examiners",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.nybarexam.org/",
    description:
      "New York's admitting authority for the bar examination: eligibility, applications and exam information.",
    evidence: ok("BOLE- OFFICIAL PAGE NEW YORK STATE BAR EXAMINATION"),
  },
  {
    organization: "Texas Board of Law Examiners",
    organizationType: "bar_admission_authority",
    slug: "texas-ble",
    title: "Texas Board of Law Examiners",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission", "character_fitness"],
    url: "https://ble.texas.gov/home",
    description:
      "Texas's admitting authority. Texas asks law students to file a declaration early in law school so character review can begin.",
    evidence: ok("Texas Board of Law Examiners - - Home"),
  },
  {
    organization: "Illinois Board of Admissions to the Bar",
    organizationType: "bar_admission_authority",
    slug: "illinois-bar-admissions",
    title: "Illinois Board of Admissions to the Bar",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.ilbaradmissions.org/",
    description:
      "Illinois's admitting authority for the bar exam and character and fitness review.",
    evidence: ok("Illinois Board of Admissions to the Bar"),
  },
  {
    organization: "Pennsylvania Board of Law Examiners",
    organizationType: "bar_admission_authority",
    slug: "pa-ble",
    title: "Pennsylvania Board of Law Examiners",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.pabarexam.org/",
    description: "Pennsylvania's admitting authority for the bar examination.",
    evidence: ok("The Pennsylvania Board of Law Examiners"),
  },
  {
    organization: "Washington State Bar Association",
    organizationType: "bar_admission_authority",
    slug: "wsba",
    title: "Washington State Bar Association",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.wsba.org/",
    description:
      "Listed by NCBE as Washington's bar admission authority; the starting point for lawyer admission in Washington.",
    evidence: ok("The Washington State Bar Association"),
  },
  {
    organization: "Arizona Supreme Court, Attorney Admissions",
    organizationType: "bar_admission_authority",
    slug: "arizona-attorney-admissions",
    title: "Arizona Attorney Admissions",
    resourceType: "official_guide",
    audience: "both",
    categories: ["bar_admission"],
    url: "https://www.azcourts.gov/cld/Attorney-Admissions",
    description: "Arizona's admitting authority for the bar exam and character and fitness review.",
    evidence: ok("Attorney Admissions"),
  },

  // ── International legal education ───────────────────────────────────────
  {
    ...LSAC,
    slug: "lsac-international",
    title: "LSAC International",
    resourceType: "official_guide",
    audience: "both",
    categories: ["international"],
    url: "https://www.lsac.org/discover-law/lsac-international-a",
    description:
      "LSAC's information for applicants outside the United States considering U.S. or Canadian law programs.",
    evidence: ok("LSAC International | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-international-transcripts",
    title: "International Transcripts",
    resourceType: "official_guide",
    audience: "students",
    categories: ["international", "lsac_cas"],
    url: "https://www.lsac.org/applying-law-school/jd-application-process/cas/requesting/international-transcripts",
    description:
      "How J.D. applicants with coursework outside the U.S., its territories or Canada have it evaluated through CAS.",
    evidence: ok("International Transcripts | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-llm-degree-programs",
    title: "LL.M. Degree Programs",
    resourceType: "official_guide",
    audience: "both",
    categories: ["international"],
    url: "https://www.lsac.org/discover-law/types-law-programs/llm-degree-programs",
    description:
      "What the Master of Laws is, who it is for (often lawyers educated abroad) and how it differs from the J.D. Whether an LL.M. leads to bar eligibility depends on the state and on the graduate's earlier legal education.",
    evidence: ok("LLM Degree | Masters of Laws | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-llm-application-process",
    title: "Application Process for LL.M. and Other Law Programs",
    resourceType: "official_guide",
    audience: "students",
    categories: ["international", "lsac_cas"],
    url: "https://www.lsac.org/llm-other-law-program-applicants/application-process-llm-other-law-programs",
    description:
      "How to apply to LL.M., master's and certificate programs through LSAC, including its LL.M. credential service.",
    evidence: ok("Application Process for LLM & Other Law Programs | LSAC"),
  },
  {
    ...LSAC,
    slug: "lsac-official-guide-llm",
    title: "LSAC Official Guide to LL.M., Master's and Certificate Programs",
    resourceType: "official_tool",
    audience: "both",
    categories: ["international"],
    url: "https://www.lsac.org/choosing-law-school/find-law-school/llm-masters-and-certificate-programs",
    description:
      "LSAC's search for post-J.D. and non-J.D. programs. The ABA approves J.D. programs only; for other degrees it grants acquiescence.",
    evidence: ok("LLM and Other Law Programs | Law School Admission Council"),
  },
  {
    organization: "New York State Board of Law Examiners",
    organizationType: "bar_admission_authority",
    slug: "ny-foreign-legal-education",
    title: "Foreign Legal Education (New York)",
    resourceType: "rules_and_standards",
    audience: "both",
    categories: ["international", "bar_admission"],
    url: "https://www.nybarexam.org/Foreign/ForeignLegalEducation.htm",
    description:
      "How New York evaluates law degrees earned outside the United States for bar exam eligibility, often the first stop for foreign-educated lawyers.",
    evidence: ok("Foreign Legal Education"),
  },
  {
    organization: "Federation of Law Societies of Canada, National Committee on Accreditation",
    organizationType: "bar_admission_authority",
    slug: "canada-nca",
    title: "National Committee on Accreditation (Canada)",
    resourceType: "official_guide",
    audience: "both",
    categories: ["international"],
    url: "https://nca.legal/",
    description:
      "The Canadian body that assesses law degrees earned outside Canada, including U.S. J.D.s, for those who want to practice in a Canadian province.",
    evidence: ok(
      "National Committee on Accreditation (NCA) - Federation of Law Societies of Canada",
    ),
  },
  {
    ...ETS,
    slug: "ets-toefl",
    title: "TOEFL",
    resourceType: "official_guide",
    audience: "students",
    categories: ["international"],
    url: "https://www.ets.org/toefl.html",
    description:
      "The English-proficiency test many U.S. law schools ask of applicants whose first language is not English. LSAC accepts TOEFL score reports.",
    evidence: ok("TOEFL English Language Test | Globally Accepted"),
  },
  {
    organization: "IELTS",
    organizationType: "testing_and_application",
    slug: "ielts",
    title: "IELTS",
    resourceType: "official_guide",
    audience: "students",
    categories: ["international"],
    url: "https://ielts.org/",
    description:
      "The International English Language Testing System, another English-proficiency test that LSAC and many law schools accept.",
    evidence: ok("IELTS | Welcome to IELTS"),
  },
  {
    organization: "EducationUSA (U.S. Department of State)",
    organizationType: "federal_government",
    slug: "educationusa",
    title: "EducationUSA",
    resourceType: "government_source",
    audience: "students",
    categories: ["international"],
    url: "https://educationusa.state.gov/",
    description:
      "The State Department's network of advising centers for international students planning study in the United States.",
    evidence: ok("EducationUSA"),
  },
  {
    organization: "U.S. Department of Homeland Security, Study in the States",
    organizationType: "federal_government",
    slug: "study-in-the-states",
    title: "Study in the States",
    resourceType: "government_source",
    audience: "students",
    categories: ["international"],
    url: "https://studyinthestates.dhs.gov/",
    description:
      "DHS's official guide to student visas and maintaining status as an international student in the United States.",
    evidence: ok("Homepage | Study in the States"),
  },
  {
    ...WISC,
    slug: "wisc-international-applicants",
    title: "International Applicants (UW–Madison)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["international"],
    url: "https://prelaw.wisc.edu/information-for-international-applicants/",
    description:
      "A pre-law office's notes for international students and alumni applying to U.S. law schools: credentials, English tests and visas.",
    evidence: ok(
      "Information for international pre-law students and alumni – Center for Pre-Law Advising – UW–Madison",
    ),
  },
  {
    ...BROWN,
    slug: "brown-international-students",
    title: "International Students (Brown)",
    resourceType: "university_guide",
    audience: "students",
    categories: ["international"],
    url: "https://prelaw.brown.edu/apply/international-students",
    description:
      "Brown's pre-law advising for international students, with a pointer to LSAC's international transcript rules.",
    evidence: ok("International Students | Pre-Law Advising | Brown University"),
  },

  // ── Pre-law advising ────────────────────────────────────────────────────
  {
    organization: "Pre-Law Advisors National Council (PLANC)",
    organizationType: "advisor_association",
    slug: "planc",
    title: "Pre-Law Advisors National Council (PLANC)",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.planc.org/",
    description:
      "The national council of the regional pre-law advisor associations, which coordinates their work with LSAC and law schools.",
    evidence: ok("Pre-Law Advisors National Coucil | PLANC"),
  },
  {
    organization: "Midwest Association of Pre-Law Advisors (MAPLA)",
    organizationType: "advisor_association",
    slug: "mapla",
    title: "Midwest Association of Pre-Law Advisors (MAPLA)",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://mapla.org/",
    description: "The regional professional association for pre-law advisors in the Midwest.",
    evidence: ok("MAPLA – Midwest Association of Pre-Law Advisors"),
  },
  {
    organization: "Southwest Association of Pre-Law Advisors (SWAPLA)",
    organizationType: "advisor_association",
    slug: "swapla",
    title: "Southwest Association of Pre-Law Advisors (SWAPLA)",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.swapla.org/",
    description: "The regional professional association for pre-law advisors in the Southwest.",
    evidence: ok("SWAPLA - Southwest Association of Pre-Law Advisors"),
  },
  {
    organization: "Pacific Coast Association of Pre-Law Advisors (PCAPLA)",
    organizationType: "advisor_association",
    slug: "pcapla",
    title: "Pacific Coast Association of Pre-Law Advisors (PCAPLA)",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.pcapla.org/",
    description:
      "The regional professional association for pre-law advisors on the Pacific Coast, known for its annual conference.",
    evidence: ok("PCAPLA - 2027 Conference"),
  },
  {
    organization: "Northeast Association of Pre-Law Advisors (NAPLA)",
    organizationType: "advisor_association",
    slug: "napla",
    title: "Northeast Association of Pre-Law Advisors (NAPLA)",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.napla.org/",
    description: "The regional professional association for pre-law advisors in the Northeast.",
    evidence: blocked("robots"),
  },
  {
    organization: "NACADA: The Global Community for Academic Advising",
    organizationType: "advisor_association",
    slug: "nacada",
    title: "NACADA: The Global Community for Academic Advising",
    resourceType: "advisor_association",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://nacada.ksu.edu/",
    description:
      "The professional association for academic advisors, with resources and communities relevant to advisors who work with pre-law students.",
    evidence: ok("NACADA > Home"),
  },
  {
    ...LSAC,
    slug: "lsac-prelaw-advisory-council",
    title: "LSAC Prelaw Advisory Council",
    resourceType: "official_guide",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.lsac.org/resources-schools/prelaw-community/prelaw-advisory-council",
    description:
      "The council of pre-law advisors that advises LSAC on the needs of applicants and advisors.",
    evidence: ok("Prelaw Advisory Council | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-advising-community-team",
    title: "LSAC Advising Community Team",
    resourceType: "official_guide",
    audience: "advisors",
    categories: ["prelaw_advising"],
    url: "https://www.lsac.org/resources-schools/prelaw-community/advising-community-team",
    description:
      "LSAC staff who support pre-law advisors, with contact information and advisor resources.",
    evidence: ok("Advising Community Team | The Law School Admission Council"),
  },
  {
    ...LSAC,
    slug: "lsac-data-library",
    title: "LSAC Data Library",
    resourceType: "data_disclosure",
    audience: "advisors",
    categories: ["prelaw_advising", "law_school_admissions"],
    url: "https://www.lsac.org/data-research/data",
    description:
      "LSAC's public data on applicant volumes, test takers and admitted students, nationally and by group.",
    evidence: ok("Legal Education Data Library | The Law School Admission Council"),
  },
  {
    ...ACCESSLEX,
    slug: "accesslex-pre-law-services",
    title: "AccessLex Pre-Law Services",
    resourceType: "nonprofit_program",
    audience: "advisors",
    categories: ["prelaw_advising", "financial_aid"],
    url: "https://www.accesslex.org/pre-law-services",
    description:
      "AccessLex's free resources, workshops and presentations for pre-law advisors, law fair coordinators and pre-law student groups.",
    evidence: ok("Pre-Law Services | AccessLex"),
  },
];

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Problems with one record's own fields, after the slug and duplicate checks. */
function recordProblems(r: SeedResource, id: string): string[] {
  const problems: string[] = [];
  if (!r.url.startsWith("https://")) problems.push(`${id}: URL must use https`);
  if (!r.title.trim() || r.title.length > 200) problems.push(`${id}: title missing or too long`);
  if (!r.organization.trim()) problems.push(`${id}: organization missing`);
  if (!r.description.trim() || r.description.length > 1000)
    problems.push(`${id}: description missing or too long`);
  if (r.categories.length < 1 || r.categories.length > 6)
    problems.push(`${id}: needs 1 to 6 categories`);
  if (new Set(r.categories).size !== r.categories.length) problems.push(`${id}: repeated category`);
  if (
    /lsac\.org\/.*(login|logon|access\.aspx|dashboard)/i.test(r.url) ||
    /os\.lsac\.org/i.test(r.url)
  )
    problems.push(`${id}: LSAC account pages are never listed`);
  if (r.evidence.kind === "fetched" && !r.evidence.pageTitle.trim())
    problems.push(`${id}: fetched evidence needs the page title`);
  return problems;
}

/** Problems that stop the loader. An empty list means the seed may be published. */
export function validateResourceSeed(list: SeedResource[] = RESOURCE_SEED): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const urls = new Set<string>();
  for (const r of list) {
    const id = r.slug || "(no slug)";
    if (!SLUG.test(r.slug) || r.slug.length > 120) problems.push(`${id}: invalid slug`);
    if (slugs.has(r.slug)) problems.push(`${id}: duplicate slug`);
    slugs.add(r.slug);
    if (urls.has(r.url)) problems.push(`${id}: duplicate URL ${r.url}`);
    urls.add(r.url);
    problems.push(...recordProblems(r, id));
  }
  return problems;
}
