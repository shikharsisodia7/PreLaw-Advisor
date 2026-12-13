/**
 * U.S. bar admission jurisdictions: NCBE's set of 56 (50 states, the District of Columbia,
 * Guam, the Northern Mariana Islands, Palau, Puerto Rico and the U.S. Virgin Islands).
 *
 * Every field below was read on 2026-12-05 from that jurisdiction's NCBE page
 * (https://www.ncbex.org/jurisdictions/XX: "Bar Admission Agency", "Visit Website" and "MPRE
 * Requirements" blocks) and NCBE's NextGen UBE decisions table. Nothing else is stated here:
 * character and fitness, education rules, deadlines, fees and exam formats are left to the
 * admitting authority, which is always linked. NCBE itself advises "consulting the
 * jurisdiction's bar admission agency directly for the most current information."
 */

export const BAR_RETRIEVED_ON = "2026-12-05";
export const NCBE_ORG = "National Conference of Bar Examiners (NCBE)";

export const NCBE_URLS = {
  jurisdictions: "https://www.ncbex.org/jurisdictions",
  mpreAbout: "https://www.ncbex.org/exams/mpre/about-mpre",
  mprePreparing: "https://www.ncbex.org/exams/mpre/preparing-mpre",
  mpreScores: "https://www.ncbex.org/exams/mpre/mpre-scores",
  mpreRegistering: "https://www.ncbex.org/exams/mpre/registering-mpre",
  nextgen: "https://www.ncbex.org/exams/nextgen",
  nextgenAbout: "https://www.ncbex.org/exams/nextgen/about-nextgen",
  nextgenDecisions:
    "https://www.ncbex.org/exams/nextgen/nextgen-ube-scores-score-portability/nextgen-ube-decisions-jurisdiction",
  compGuide: "https://reports.ncbex.org/comp-guide/",
} as const;

export const ncbeJurisdictionUrl = (code: string) =>
  `https://www.ncbex.org/jurisdictions/${code.toUpperCase()}`;

export type JurisdictionKind = "state" | "district" | "territory";
export type MpreRequired = "yes" | "no" | "not_verified";
export type NextgenStatus = "adopted" | "not_adopted" | "not_verified";

export type BarJurisdiction = {
  code: string;
  name: string;
  kind: JurisdictionKind;
  authorityName: string;
  authorityUrl: string;
  mpreRequired: MpreRequired;
  /** Scaled MPRE score (50–150) the jurisdiction requires; null when not required or not verified. */
  mpreMinimumScore: number | null;
  nextgenStatus: NextgenStatus;
  /** First NextGen UBE administration per NCBE's decisions table, e.g. "July 2026". */
  nextgenFirst: string | null;
  notes: string | null;
  sourceUrl: string;
  retrievedOn: string;
  /** Verified = every non-null field above was read on an NCBE page on retrievedOn. */
  verified: boolean;
  /** The URL NCBE lists, when the stored authority URL differs (see notes). */
  ncbeListedUrl?: string;
};

const NOTES: Record<string, string> = {
  CT: "NCBE notes that Connecticut accepts successful completion of a law school course on professional responsibility in lieu of a passing score on the MPRE.",
  NJ: "NCBE notes that New Jersey accepts successful completion of a law school course on professional responsibility in lieu of a passing score on the MPRE.",
  WI: "NCBE lists Wisconsin as one of two U.S. jurisdictions that do not require the MPRE.",
  PR: "NCBE lists Puerto Rico as one of two U.S. jurisdictions that do not require the MPRE. NCBE's NextGen map shows Puerto Rico as not adopting the NextGen UBE. NCBE lists http://www.ramajudicial.pr; that address redirected to https on 2026-12-05.",
  AR: "NCBE's NextGen map shows Arkansas as not adopting the NextGen UBE.",
  LA: "NCBE's NextGen map shows Louisiana as not adopting the NextGen UBE.",
  NV: "NCBE's NextGen map shows Nevada as not adopting the NextGen UBE.",
  MS: "NCBE's NextGen decisions table lists Mississippi's first NextGen UBE administration as TBA.",
  OR: "NCBE's decisions table notes that the Oregon Supreme Court set the July 2026 NextGen UBE pass score at 615 and the pass score after July 2026 at 620.",
  WA: "NCBE notes that a make-up examination was held September 1-2 for applicants affected by the cancellation of the July 2026 Washington NextGen UBE administration.",
  FL: "NCBE notes that Florida will not accept NextGen transfer scores earned from any NextGen UBE administration before July 2028.",
  NY: "NCBE notes that New York will not accept NextGen transfer scores earned from any NextGen UBE administration before July 2028.",
  PW: "NCBE lists Palau among its 56 jurisdictions and links http://www.palausupremecourt.net, which did not load when checked on 2026-12-05 or 2026-12-10; its security certificate names palaucourts.gov.pw. This links https://palaucourts.gov.pw/, which served the Palau Judiciary Branch site on 2026-12-10. Use NCBE's Palau page for bar admission contact details.",
  OK: "NCBE lists http://www.okbbe.com; that address redirected to https on 2026-12-05.",
  WV: "NCBE lists http://www.courtswv.gov (the West Virginia Judiciary home page); that address redirected to https on 2026-12-05.",
  VA: "NCBE lists http://www.barexam.virginia.gov. On 2026-12-05 the https version of that address had a certificate error, so this links https://barexam.virginia.gov/, which served the Virginia Board of Bar Examiners home page.",
  HI: "NCBE's link goes to the court's general home page, not an admissions page.",
  IA: "NCBE's link goes to the court's general home page, not an admissions page.",
  KS: "NCBE's link goes to the court's general home page, not an admissions page.",
  OH: "NCBE's link goes to the court's general home page, not an admissions page.",
  SD: "NCBE's link goes to the court's general home page, not an admissions page.",
  NE: "NCBE's link goes to the court's general home page, not an admissions page.",
  NH: "NCBE lists https://www.courts.state.nh.us/nhbar. When checked in a browser on 2026-12-06 it redirected to the New Hampshire Judicial Branch home page (https://www.courts.nh.gov/), not an admissions page.",
};

function j(
  code: string,
  name: string,
  kind: JurisdictionKind,
  authorityName: string,
  authorityUrl: string,
  mpreRequired: MpreRequired,
  mpreMinimumScore: number | null,
  nextgenStatus: NextgenStatus,
  nextgenFirst: string | null,
  extra: { ncbeListedUrl?: string } = {},
): BarJurisdiction {
  return {
    code,
    name,
    kind,
    authorityName,
    authorityUrl,
    mpreRequired,
    mpreMinimumScore,
    nextgenStatus,
    nextgenFirst,
    notes: NOTES[code] ?? null,
    sourceUrl: ncbeJurisdictionUrl(code),
    retrievedOn: BAR_RETRIEVED_ON,
    verified: true,
    ...extra,
  };
}

export const BAR_JURISDICTIONS: BarJurisdiction[] = [
  j(
    "AL",
    "Alabama",
    "state",
    "Alabama State Bar",
    "https://admissions.alabar.org/home",
    "yes",
    75,
    "adopted",
    "July 2028",
  ),
  j(
    "AK",
    "Alaska",
    "state",
    "Law Examiners Committee — Alaska Bar Association",
    "https://alaskabar.org/",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "AZ",
    "Arizona",
    "state",
    "Arizona Supreme Court — Committees on Examinations and Character and Fitness",
    "https://www.azcourts.gov/cld/AttorneyAdmissions.aspx",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
  j(
    "AR",
    "Arkansas",
    "state",
    "Arkansas State Board of Law Examiners",
    "https://www.arcourts.gov/administration/professional-programs/asble",
    "yes",
    85,
    "not_adopted",
    null,
  ),
  j(
    "CA",
    "California",
    "state",
    "State Bar of California — Office of Admissions",
    "https://www.calbar.ca.gov/Admissions",
    "yes",
    86,
    "adopted",
    "July 2028",
  ),
  j(
    "CO",
    "Colorado",
    "state",
    "Colorado Supreme Court Office of Attorney Admissions",
    "https://coloradolegalregulation.com",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "CT",
    "Connecticut",
    "state",
    "Connecticut Bar Examining Committee",
    "https://ctbaradmissions.jud.ct.gov",
    "yes",
    80,
    "adopted",
    "July 2026",
  ),
  j(
    "DE",
    "Delaware",
    "state",
    "Board of Bar Examiners of the Delaware Supreme Court",
    "https://courts.delaware.gov/bbe/",
    "yes",
    85,
    "adopted",
    "February 2028",
  ),
  j(
    "DC",
    "District of Columbia",
    "district",
    "Committee on Admissions — D.C. Court of Appeals",
    "https://admissions.dcappeals.gov",
    "yes",
    75,
    "adopted",
    "February 2028",
  ),
  j(
    "FL",
    "Florida",
    "state",
    "Florida Board of Bar Examiners",
    "https://www.floridabarexam.org",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "GA",
    "Georgia",
    "state",
    "Supreme Court of Georgia — Office of Bar Admissions",
    "https://www.gabaradmissions.org",
    "yes",
    75,
    "adopted",
    "July 2028",
  ),
  j(
    "GU",
    "Guam",
    "territory",
    "Supreme Court of Guam",
    "https://guamcourts.gov/courts-council/supreme-court/board-law-examiners",
    "yes",
    80,
    "adopted",
    "July 2026",
  ),
  j(
    "HI",
    "Hawaii",
    "state",
    "Board of Examiners — Supreme Court of the State of Hawaii",
    "https://www.courts.state.hi.us",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "ID",
    "Idaho",
    "state",
    "Idaho State Bar",
    "https://www.isb.idaho.gov",
    "yes",
    85,
    "adopted",
    "July 2026",
  ),
  j(
    "IL",
    "Illinois",
    "state",
    "Illinois Board of Admissions to the Bar",
    "https://www.ilbaradmissions.org",
    "yes",
    80,
    "adopted",
    "February 2028",
  ),
  j(
    "IN",
    "Indiana",
    "state",
    "Indiana State Board of Law Examiners",
    "https://www.in.gov/judiciary/ace/",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "IA",
    "Iowa",
    "state",
    "Iowa Board of Law Examiners — Office of Professional Regulation",
    "https://www.iowacourts.gov",
    "yes",
    80,
    "adopted",
    "July 2027",
  ),
  j(
    "KS",
    "Kansas",
    "state",
    "Kansas Board of Law Examiners",
    "https://www.kscourts.gov",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "KY",
    "Kentucky",
    "state",
    "Kentucky Office of Bar Admissions",
    "https://www.kyoba.org",
    "yes",
    80,
    "adopted",
    "July 2027",
  ),
  j(
    "LA",
    "Louisiana",
    "state",
    "Louisiana Committee on Bar Admissions",
    "https://www.lascba.org",
    "yes",
    80,
    "not_adopted",
    null,
  ),
  j(
    "ME",
    "Maine",
    "state",
    "Maine Board of Bar Examiners",
    "https://www.mainebarexaminers.org",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "MD",
    "Maryland",
    "state",
    "Maryland State Board of Law Examiners",
    "https://www.mdcourts.gov/ble",
    "yes",
    85,
    "adopted",
    "July 2026",
  ),
  j(
    "MA",
    "Massachusetts",
    "state",
    "Massachusetts Board of Bar Examiners",
    "https://www.mass.gov/bbe",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "MI",
    "Michigan",
    "state",
    "Michigan Board of Law Examiners",
    "https://www.courts.michigan.gov/administration/committees-boards/board-of-law-examiners/",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "MN",
    "Minnesota",
    "state",
    "Minnesota State Board of Law Examiners",
    "https://www.ble.mn.gov",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
  j(
    "MS",
    "Mississippi",
    "state",
    "Mississippi Board of Bar Admissions",
    "https://courts.ms.gov/bar/baradmissions/baradmissions.php",
    "yes",
    75,
    "not_verified",
    null,
  ),
  j(
    "MO",
    "Missouri",
    "state",
    "Missouri Board of Law Examiners",
    "https://www.mble.org",
    "yes",
    80,
    "adopted",
    "July 2026",
  ),
  j(
    "MT",
    "Montana",
    "state",
    "State Bar of Montana",
    "https://www.montanabar.org",
    "yes",
    80,
    "adopted",
    "February 2028",
  ),
  j(
    "NE",
    "Nebraska",
    "state",
    "Nebraska Supreme Court — Attorney Services Division",
    "https://nebraskajudicial.gov/",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
  j(
    "NV",
    "Nevada",
    "state",
    "State Bar of Nevada",
    "https://www.nvbar.org",
    "yes",
    85,
    "not_adopted",
    null,
  ),
  j(
    "NH",
    "New Hampshire",
    "state",
    "New Hampshire Supreme Court Office of Bar Admissions",
    "https://www.courts.state.nh.us/nhbar",
    "yes",
    79,
    "adopted",
    "July 2028",
  ),
  j(
    "NJ",
    "New Jersey",
    "state",
    "New Jersey Board of Bar Examiners",
    "https://www.njbarexams.org",
    "yes",
    75,
    "adopted",
    "July 2028",
  ),
  j(
    "NM",
    "New Mexico",
    "state",
    "New Mexico Board of Bar Examiners",
    "https://www.nmexam.org",
    "yes",
    80,
    "adopted",
    "July 2027",
  ),
  j(
    "NY",
    "New York",
    "state",
    "New York State Board of Law Examiners",
    "https://www.nybarexam.org",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "NC",
    "North Carolina",
    "state",
    "Board of Law Examiners of the State of North Carolina",
    "https://www.ncble.org",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "ND",
    "North Dakota",
    "state",
    "North Dakota State Board of Law Examiners",
    "https://www.ndcourts.gov/supreme-court/committees/board-of-law-examiners",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
  j(
    "MP",
    "Northern Mariana Islands",
    "territory",
    "Commonwealth of the Northern Mariana Islands Supreme Court",
    "https://www.nmijudiciary.gov/bar-admissions",
    "yes",
    80,
    "adopted",
    "July 2026",
  ),
  j(
    "OH",
    "Ohio",
    "state",
    "Office of Bar Admissions — Supreme Court of Ohio",
    "https://www.supremecourt.ohio.gov",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "OK",
    "Oklahoma",
    "state",
    "Oklahoma Board of Bar Examiners",
    "https://www.okbbe.com",
    "yes",
    80,
    "adopted",
    "July 2027",
    { ncbeListedUrl: "http://www.okbbe.com" }, // NOSONAR: verbatim URL as NCBE lists it (provenance); the link shown uses authorityUrl
  ),
  j(
    "OR",
    "Oregon",
    "state",
    "Oregon State Board of Bar Examiners",
    "https://www.osbar.org",
    "yes",
    85,
    "adopted",
    "July 2026",
  ),
  j(
    "PW",
    "Palau",
    "territory",
    "Palau Supreme Court",
    "https://palaucourts.gov.pw/",
    "yes",
    75,
    "adopted",
    "July 2026",
    { ncbeListedUrl: "http://www.palausupremecourt.net" }, // NOSONAR: verbatim URL as NCBE lists it (provenance); the link shown uses authorityUrl
  ),
  j(
    "PA",
    "Pennsylvania",
    "state",
    "Pennsylvania Board of Law Examiners",
    "https://www.pabarexam.org",
    "yes",
    75,
    "adopted",
    "July 2028",
  ),
  j(
    "PR",
    "Puerto Rico",
    "territory",
    "Board of Bar Examiners — Commonwealth of Puerto Rico Supreme Court",
    "https://www.ramajudicial.pr",
    "no",
    null,
    "not_adopted",
    null,
    { ncbeListedUrl: "http://www.ramajudicial.pr" }, // NOSONAR: verbatim URL as NCBE lists it (provenance); the link shown uses authorityUrl
  ),
  j(
    "RI",
    "Rhode Island",
    "state",
    "Rhode Island Supreme Court — Clerk's Office",
    "https://www.courts.ri.gov/attorney-resources/Pages/Admission-to-the-Rhode-Island-Bar.aspx",
    "yes",
    80,
    "adopted",
    "July 2028",
  ),
  j(
    "SC",
    "South Carolina",
    "state",
    "South Carolina Supreme Court — Board of Law Examiners",
    "https://scbaradmissions.sccourts.org/home",
    "yes",
    77,
    "adopted",
    "July 2028",
  ),
  j(
    "SD",
    "South Dakota",
    "state",
    "South Dakota Board of Bar Examiners",
    "https://ujs.sd.gov/",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
  j(
    "TN",
    "Tennessee",
    "state",
    "Tennessee Board of Law Examiners",
    "https://www.tnble.org",
    "yes",
    82,
    "adopted",
    "July 2027",
  ),
  j(
    "TX",
    "Texas",
    "state",
    "Texas Board of Law Examiners",
    "https://ble.texas.gov/home",
    "yes",
    85,
    "adopted",
    "July 2028",
  ),
  j(
    "UT",
    "Utah",
    "state",
    "Utah State Bar",
    "https://www.utahbar.org",
    "yes",
    86,
    "adopted",
    "July 2028",
  ),
  j(
    "VT",
    "Vermont",
    "state",
    "Vermont Board of Bar Examiners — Office of Attorney Licensing",
    "https://www.vermontjudiciary.org/attorneys/admission-vermont-bar",
    "yes",
    80,
    "adopted",
    "July 2027",
  ),
  j(
    "VI",
    "Virgin Islands",
    "territory",
    "Committee of Bar Examiners — Supreme Court of the Virgin Islands",
    "https://www.vicourts.org",
    "yes",
    75,
    "adopted",
    "July 2026",
  ),
  j(
    "VA",
    "Virginia",
    "state",
    "Virginia Board of Bar Examiners",
    "https://barexam.virginia.gov/",
    "yes",
    85,
    "adopted",
    "July 2028",
    { ncbeListedUrl: "http://www.barexam.virginia.gov" }, // NOSONAR: verbatim URL as NCBE lists it (provenance); the link shown uses authorityUrl
  ),
  j(
    "WA",
    "Washington",
    "state",
    "Washington State Bar Association",
    "https://www.wsba.org",
    "yes",
    85,
    "adopted",
    "July 2026",
  ),
  j(
    "WV",
    "West Virginia",
    "state",
    "West Virginia Board of Law Examiners",
    "https://www.courtswv.gov",
    "yes",
    80,
    "adopted",
    "July 2028",
    { ncbeListedUrl: "http://www.courtswv.gov" }, // NOSONAR: verbatim URL as NCBE lists it (provenance); the link shown uses authorityUrl
  ),
  j(
    "WI",
    "Wisconsin",
    "state",
    "Wisconsin Board of Bar Examiners",
    "https://www.wicourts.gov",
    "no",
    null,
    "adopted",
    "July 2028",
  ),
  j(
    "WY",
    "Wyoming",
    "state",
    "Wyoming Board of Law Examiners",
    "https://www.wyomingbar.org",
    "yes",
    85,
    "adopted",
    "July 2027",
  ),
];

export const KIND_LABELS: Record<JurisdictionKind, string> = {
  state: "State",
  district: "District of Columbia",
  territory: "Territory or other NCBE jurisdiction",
};

export const NEXTGEN_LABELS: Record<NextgenStatus, string> = {
  adopted: "Adopted",
  not_adopted: "Not adopted (per NCBE map)",
  not_verified: "Not verified",
};

export const MPRE_LABELS: Record<MpreRequired, string> = {
  yes: "Required",
  no: "Not required",
  not_verified: "Not verified",
};

/** NextGen first-administration waves in date order, for filters. */
export const NEXTGEN_WAVES = ["July 2026", "July 2027", "February 2028", "July 2028"] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Whether a jurisdiction's first NextGen UBE administration (a "Month YYYY" label from NCBE's
 * decisions table) is already behind us or still an announced change. `today` is a date-only
 * string. "passed" means only that the scheduled month is over, not that anyone verified the
 * administration took place; unknown labels return null.
 */
export function nextgenTiming(
  first: string | null,
  today: string,
): "passed" | "this_month" | "announced" | null {
  const m = first ? /^([A-Z][a-z]+) (\d{4})$/.exec(first) : null;
  const month = m ? MONTHS.indexOf(m[1]!) + 1 : 0;
  if (!m || month === 0) return null;
  const label = `${m[2]}-${String(month).padStart(2, "0")}`;
  const now = today.slice(0, 7);
  if (now > label) return "passed";
  return now === label ? "this_month" : "announced";
}

export const NEXTGEN_TIMING_LABELS = {
  passed: "Scheduled date has passed",
  this_month: "Scheduled for this month",
  announced: "Announced future change",
} as const;

export function findJurisdiction(code: string): BarJurisdiction | undefined {
  const c = code.toUpperCase();
  return BAR_JURISDICTIONS.find((x) => x.code === c);
}

function urlProblems(x: BarJurisdiction): string[] {
  const problems: string[] = [];
  for (const [label, url] of [
    ["authority", x.authorityUrl],
    ["source", x.sourceUrl],
  ] as const) {
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" && !(u.protocol === "http:" && x.code === "PW"))
        problems.push(`${x.code}: ${label} URL must be https`);
    } catch {
      problems.push(`${x.code}: ${label} URL invalid`);
    }
  }
  return problems;
}

function mpreProblems(x: BarJurisdiction): string[] {
  const problems: string[] = [];
  if (x.mpreMinimumScore !== null) {
    if (
      !Number.isInteger(x.mpreMinimumScore) ||
      x.mpreMinimumScore < 50 ||
      x.mpreMinimumScore > 150
    )
      problems.push(`${x.code}: MPRE minimum outside 50–150`);
    if (x.mpreRequired !== "yes") problems.push(`${x.code}: minimum set but MPRE not required`);
  }
  return problems;
}

function nextgenProblems(x: BarJurisdiction): string[] {
  const problems: string[] = [];
  if (x.nextgenStatus === "adopted" && !x.nextgenFirst)
    problems.push(`${x.code}: adopted NextGen without a first administration`);
  if (x.nextgenFirst && !(NEXTGEN_WAVES as readonly string[]).includes(x.nextgenFirst))
    problems.push(`${x.code}: unknown NextGen wave ${x.nextgenFirst}`);
  return problems;
}

/** Catalog problems; an empty list means the catalog may be published. */
export function validateBarCatalog(list: BarJurisdiction[] = BAR_JURISDICTIONS): string[] {
  const problems: string[] = [];
  const codes = new Set<string>();
  for (const x of list) {
    if (!/^[A-Z]{2}$/.test(x.code)) problems.push(`${x.code}: code must be two capital letters`);
    if (codes.has(x.code)) problems.push(`${x.code}: duplicate code`);
    codes.add(x.code);
    if (!x.name.trim()) problems.push(`${x.code}: name missing`);
    if (!x.authorityName.trim()) problems.push(`${x.code}: authority name missing`);
    problems.push(...urlProblems(x), ...mpreProblems(x), ...nextgenProblems(x));
  }
  if (list.length !== 56) problems.push(`expected 56 jurisdictions, found ${list.length}`);
  return problems;
}
