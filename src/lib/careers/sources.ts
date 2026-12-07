/**
 * Official sources for the Legal Career Explorer. Every URL here was opened and read on the
 * retrieval date (BLS pages through a browser fetch because bls.gov refuses scripted requests;
 * O*NET, USPTO, NCBE, the House Lobbying Disclosure site, DOJ, LSC and the U.S. Courts sites
 * directly). Only facts those pages state are used in requirement notes.
 */

export const CAREERS_RETRIEVED_ON = "2026-12-05";

type Source = { organization: string; title: string; url: string };

const BLS = "U.S. Bureau of Labor Statistics";
const ONET = "O*NET OnLine (U.S. Department of Labor)";

const onet = (code: string, title: string): Source => ({
  organization: ONET,
  title: `${title} (${code})`,
  url: `https://www.onetonline.org/link/summary/${code}`,
});

export const CAREER_SOURCES = {
  bls_lawyers: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Lawyers",
    url: "https://www.bls.gov/ooh/legal/lawyers.htm",
  },
  bls_paralegals: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Paralegals and Legal Assistants",
    url: "https://www.bls.gov/ooh/legal/paralegals-and-legal-assistants.htm",
  },
  bls_judges: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Judges and Hearing Officers",
    url: "https://www.bls.gov/ooh/legal/judges-and-hearing-officers.htm",
  },
  bls_arbitrators: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Arbitrators, Mediators, and Conciliators",
    url: "https://www.bls.gov/ooh/legal/arbitrators-mediators-and-conciliators.htm",
  },
  bls_court_reporters: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Court Reporters and Simultaneous Captioners",
    url: "https://www.bls.gov/ooh/legal/court-reporters.htm",
  },
  bls_compliance: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Compliance Officers",
    url: "https://www.bls.gov/ooh/business-and-financial/compliance-officers.htm",
  },
  bls_postsecondary: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Postsecondary Teachers",
    url: "https://www.bls.gov/ooh/education-training-and-library/postsecondary-teachers.htm",
  },
  bls_librarians: {
    organization: BLS,
    title: "Occupational Outlook Handbook: Librarians and Library Media Specialists",
    url: "https://www.bls.gov/ooh/education-training-and-library/librarians.htm",
  },
  onet_lawyers: onet("23-1011.00", "Lawyers"),
  onet_law_clerks: onet("23-1012.00", "Judicial Law Clerks"),
  onet_paralegals: onet("23-2011.00", "Paralegals and Legal Assistants"),
  onet_alj: onet("23-1021.00", "Administrative Law Judges, Adjudicators, and Hearing Officers"),
  onet_arbitrators: onet("23-1022.00", "Arbitrators, Mediators, and Conciliators"),
  onet_judges: onet("23-1023.00", "Judges, Magistrate Judges, and Magistrates"),
  onet_court_reporters: onet("27-3092.00", "Court Reporters and Simultaneous Captioners"),
  onet_compliance: onet("13-1041.00", "Compliance Officers"),
  onet_regulatory: onet("13-1041.07", "Regulatory Affairs Specialists"),
  onet_law_teachers: onet("25-1112.00", "Law Teachers, Postsecondary"),
  onet_title_examiners: onet("23-2093.00", "Title Examiners, Abstractors, and Searchers"),
  onet_court_clerks: onet("43-4031.00", "Court, Municipal, and License Clerks"),
  onet_librarians: onet("25-4022.00", "Librarians and Media Collections Specialists"),
  onet_legal_support: onet("23-2099.00", "Legal Support Workers, All Other"),
  ncbe_jurisdictions: {
    organization: "National Conference of Bar Examiners",
    title: "Bar admission information by jurisdiction",
    url: "https://www.ncbex.org/jurisdictions",
  },
  ncbe_mpre: {
    organization: "National Conference of Bar Examiners",
    title: "About the MPRE",
    url: "https://www.ncbex.org/exams/mpre/about-mpre",
  },
  uspto_practitioner: {
    organization: "United States Patent and Trademark Office",
    title: "Becoming a patent practitioner",
    url: "https://www.uspto.gov/learning-and-resources/patent-and-trademark-practitioners/becoming-patent-practitioner",
  },
  uspto_grb: {
    organization: "United States Patent and Trademark Office",
    title: "General Requirements Bulletin for admission to the examination for registration",
    url: "https://www.uspto.gov/sites/default/files/documents/OED_GRB.pdf",
  },
  lda_guidance: {
    organization: "Clerk of the U.S. House of Representatives and Secretary of the U.S. Senate",
    title: "Lobbying Disclosure Act Guidance",
    url: "https://lobbyingdisclosure.house.gov/ldaguidance.pdf",
  },
  army_jag: {
    organization: "U.S. Army",
    title: "Judge Advocate General's Corps (JAG)",
    url: "https://www.goarmy.com/careers-and-jobs/specialty-careers/law",
  },
  eoir_accreditation: {
    organization: "U.S. Department of Justice, Executive Office for Immigration Review",
    title: "Recognition and Accreditation Program",
    url: "https://www.justice.gov/eoir/recognition-and-accreditation-program",
  },
  doj_entry_level: {
    organization: "U.S. Department of Justice",
    title: "Legal Careers: Entry-Level Attorneys (Attorney General's Honors Program)",
    url: "https://www.justice.gov/legal-careers/entry-level-attorneys",
  },
  lsc_legal_aid: {
    organization: "Legal Services Corporation",
    title: "What are Legal Services?",
    url: "https://www.lsc.gov/about-lsc/what-legal-aid",
  },
  oscar: {
    organization: "Administrative Office of the U.S. Courts",
    title: "OSCAR: Online System for Clerkship Application and Review",
    url: "https://oscar.uscourts.gov/",
  },
  uscourts_careers: {
    organization: "Administrative Office of the U.S. Courts",
    title: "Careers in the federal Judiciary",
    url: "https://www.uscourts.gov/careers",
  },
} as const satisfies Record<string, Source>;

export type CareerSourceKey = keyof typeof CAREER_SOURCES;
