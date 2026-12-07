import { CAREER_SOURCES, CAREERS_RETRIEVED_ON } from "./sources";

/**
 * Official labor-market figures, read from the BLS Occupational Outlook Handbook and from
 * O*NET OnLine (which republishes BLS 2025 wage data and 2025–2035 projections) on the
 * retrieval date. A career is mapped to an occupation only where the BLS occupation genuinely
 * corresponds to the role. Careers with no corresponding occupation show "Not reported by an
 * official source"; nothing is estimated.
 */
export type LaborFigure = {
  socCode: string;
  occupationTitle: string;
  /** Wage reference period as the source states it. */
  referencePeriod: string;
  medianAnnualWage: number | null;
  /** Projected change in employment, percent, when the source gives a single number. */
  outlookPercent: number | null;
  outlookPeriod: string | null;
  outlookText: string | null;
  typicalEntryEducation: string | null;
  sourceOrganization: string;
  sourceUrl: string;
  retrievedOn: string;
  note: string | null;
};

const OOH = "U.S. Bureau of Labor Statistics, Occupational Outlook Handbook";
const ONET = "O*NET OnLine (U.S. Department of Labor), from BLS 2025 wage data and projections";
const PROJ = "2025–35";

export const LABOR_FIGURES = {
  lawyers: {
    socCode: "23-1011",
    occupationTitle: "Lawyers",
    referencePeriod: "May 2025",
    medianAnnualWage: 159670,
    outlookPercent: 5,
    outlookPeriod: PROJ,
    outlookText: "Faster than average",
    typicalEntryEducation: "Doctoral or professional degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_lawyers.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "BLS reports one figure for all lawyers. It does not break out practice areas, employers or job titles, so this is not specific to this role.",
  },
  judicial_law_clerks: {
    socCode: "23-1012",
    occupationTitle: "Judicial Law Clerks",
    referencePeriod: "2025",
    medianAnnualWage: 64920,
    outlookPercent: null,
    outlookPeriod: PROJ,
    outlookText: "Average (3% to 4%)",
    typicalEntryEducation: null,
    sourceOrganization: ONET,
    sourceUrl: CAREER_SOURCES.onet_law_clerks.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "BLS has no Occupational Outlook Handbook profile for this occupation; the figure is the BLS wage estimate as published by O*NET.",
  },
  paralegals: {
    socCode: "23-2011",
    occupationTitle: "Paralegals and Legal Assistants",
    referencePeriod: "May 2025",
    medianAnnualWage: 62890,
    outlookPercent: 0,
    outlookPeriod: PROJ,
    outlookText: "Little or no change",
    typicalEntryEducation: "Associate's degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_paralegals.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "BLS reports paralegals and legal assistants as one occupation.",
  },
  alj: {
    socCode: "23-1021",
    occupationTitle: "Administrative Law Judges, Adjudicators, and Hearing Officers",
    referencePeriod: "May 2025",
    medianAnnualWage: 117860,
    outlookPercent: 0,
    outlookPeriod: PROJ,
    outlookText: "Little or no change",
    typicalEntryEducation: "Doctoral or professional degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_judges.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Detailed occupation on the BLS Judges and Hearing Officers page; it includes adjudicators and hearing officers who are not titled judges.",
  },
  arbitrators: {
    socCode: "23-1022",
    occupationTitle: "Arbitrators, Mediators, and Conciliators",
    referencePeriod: "May 2025",
    medianAnnualWage: 75530,
    outlookPercent: 5,
    outlookPeriod: PROJ,
    outlookText: "Faster than average",
    typicalEntryEducation: "Bachelor's degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_arbitrators.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "BLS reports arbitrators, mediators and conciliators as one occupation.",
  },
  judges: {
    socCode: "23-1023",
    occupationTitle: "Judges, Magistrate Judges, and Magistrates",
    referencePeriod: "May 2025",
    medianAnnualWage: 153990,
    outlookPercent: 3,
    outlookPeriod: PROJ,
    outlookText: null,
    typicalEntryEducation: "Doctoral or professional degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_judges.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Detailed occupation on the BLS Judges and Hearing Officers page. It covers judges at every level of government together.",
  },
  court_reporters: {
    socCode: "27-3092",
    occupationTitle: "Court Reporters and Simultaneous Captioners",
    referencePeriod: "May 2025",
    medianAnnualWage: 72420,
    outlookPercent: 0,
    outlookPeriod: PROJ,
    outlookText: "Little or no change",
    typicalEntryEducation: "Postsecondary nondegree award",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_court_reporters.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Includes simultaneous captioners who do not work in courts.",
  },
  compliance: {
    socCode: "13-1041",
    occupationTitle: "Compliance Officers",
    referencePeriod: "May 2025",
    medianAnnualWage: 80730,
    outlookPercent: 4,
    outlookPeriod: PROJ,
    outlookText: "As fast as average",
    typicalEntryEducation: "Bachelor's degree",
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_compliance.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Covers compliance officers in every industry and at every level of seniority.",
  },
  regulatory_affairs: {
    socCode: "13-1041",
    occupationTitle: "Compliance Officers (includes Regulatory Affairs Specialists, 13-1041.07)",
    referencePeriod: "2025",
    medianAnnualWage: 80730,
    outlookPercent: null,
    outlookPeriod: PROJ,
    outlookText: "Average (3% to 4%)",
    typicalEntryEducation: null,
    sourceOrganization: ONET,
    sourceUrl: CAREER_SOURCES.onet_regulatory.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "O*NET classifies Regulatory Affairs Specialists within Compliance Officers. BLS publishes one wage figure for the whole Compliance Officers occupation, not for regulatory affairs alone.",
  },
  law_teachers: {
    socCode: "25-1112",
    occupationTitle: "Law Teachers, Postsecondary",
    referencePeriod: "May 2025",
    medianAnnualWage: 128500,
    outlookPercent: 3,
    outlookPeriod: PROJ,
    outlookText: null,
    typicalEntryEducation: null,
    sourceOrganization: OOH,
    sourceUrl: CAREER_SOURCES.bls_postsecondary.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Detailed occupation on the BLS Postsecondary Teachers page. It includes full-time and part-time law teachers.",
  },
  title_examiners: {
    socCode: "23-2093",
    occupationTitle: "Title Examiners, Abstractors, and Searchers",
    referencePeriod: "2025",
    medianAnnualWage: 58650,
    outlookPercent: null,
    outlookPeriod: PROJ,
    outlookText: "Slower than average (1% to 2%)",
    typicalEntryEducation: null,
    sourceOrganization: ONET,
    sourceUrl: CAREER_SOURCES.onet_title_examiners.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Includes abstractors and title searchers.",
  },
  court_clerks: {
    socCode: "43-4031",
    occupationTitle: "Court, Municipal, and License Clerks",
    referencePeriod: "2025",
    medianAnnualWage: 48700,
    outlookPercent: null,
    outlookPeriod: PROJ,
    outlookText: "Average (3% to 4%)",
    typicalEntryEducation: null,
    sourceOrganization: ONET,
    sourceUrl: CAREER_SOURCES.onet_court_clerks.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "This occupation also includes municipal and license clerks; BLS does not report court clerks separately.",
  },
  librarians: {
    socCode: "25-4022",
    occupationTitle: "Librarians and Media Collections Specialists",
    referencePeriod: "2025",
    medianAnnualWage: 68270,
    outlookPercent: null,
    outlookPeriod: PROJ,
    outlookText: "Average (3% to 4%)",
    typicalEntryEducation: null,
    sourceOrganization: ONET,
    sourceUrl: CAREER_SOURCES.onet_librarians.url,
    retrievedOn: CAREERS_RETRIEVED_ON,
    note: "Covers all librarians. BLS does not report law librarians separately.",
  },
} as const satisfies Record<string, LaborFigure>;

export type SocKey = keyof typeof LABOR_FIGURES;
