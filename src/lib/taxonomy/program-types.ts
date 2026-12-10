/**
 * Degree and program types. Degree TYPES (what credential a student earns and in what format)
 * are kept apart from AREAS OF LAW (what the study is about): a "Health Law LL.M." has the
 * type `llm` and may be linked to the area `health-law`.
 */

export type ProgramCategory =
  | "jd_format"
  | "post_jd"
  | "non_jd_masters"
  | "certificate"
  | "joint_degree"
  | "curricular"
  | "experiential"
  | "center"
  | "cocurricular"
  | "other";

export const PROGRAM_CATEGORIES: Record<ProgramCategory, { name: string; description: string }> = {
  jd_format: {
    name: "J.D. formats",
    description:
      "The Juris Doctor is the professional degree that qualifies graduates to sit for the bar in every U.S. jurisdiction. Schools offer it in different schedules and modes of delivery.",
  },
  joint_degree: {
    name: "Joint and dual degrees",
    description:
      "A J.D. earned together with a second degree, usually in less time than the two would take separately. Each pairing is specific to the school that offers it.",
  },
  post_jd: {
    name: "Advanced law degrees",
    description:
      "Degrees for people who already hold a first degree in law, in the United States or abroad.",
  },
  non_jd_masters: {
    name: "Master's degrees for non-lawyers",
    description:
      "Graduate degrees in legal studies for professionals who work with the law but do not intend to practise. They do not qualify graduates to sit for the bar.",
  },
  certificate: {
    name: "Certificates",
    description:
      "Credentials a school awards for completing a defined set of courses, either alongside the J.D. or as a stand-alone program.",
  },
  curricular: {
    name: "Concentrations and courses of study",
    description: "Defined paths through the J.D. curriculum and study at partner institutions.",
  },
  experiential: {
    name: "Clinics and field placements",
    description: "Supervised legal work with real clients or in real legal settings, for credit.",
  },
  center: {
    name: "Centers and institutes",
    description:
      "Research and program centers that organize a school's teaching, scholarship and events in a field.",
  },
  cocurricular: {
    name: "Journals and advocacy programs",
    description: "Student-edited publications and competitive advocacy programs.",
  },
  other: { name: "Other programs", description: "Structured offerings that fit no other type." },
};

const JD_APPROVAL =
  "The ABA Council approves law schools and the J.D. programs they offer. This is the approval that matters for bar eligibility.";
const NON_JD =
  "The ABA Council does not approve or accredit this kind of program. A school must obtain the Council's acquiescence before offering a degree other than the J.D.; acquiescence means only that the Council found the program would not detract from the school's J.D. program.";
const NOT_REVIEWED =
  "Offered within or alongside an approved J.D. program. The ABA Council does not separately approve individual offerings of this kind.";

export type ProgramTypeSeed = {
  key: string;
  name: string;
  pluralName: string;
  category: ProgramCategory;
  description: string;
  abaRelationship: string;
  sortOrder: number;
};

export const PROGRAM_TYPES: ProgramTypeSeed[] = [
  {
    key: "jd_full_time",
    name: "Full-time J.D.",
    pluralName: "Full-time J.D. programs",
    category: "jd_format",
    description: "The J.D. studied full time, usually over three academic years.",
    abaRelationship: JD_APPROVAL,
    sortOrder: 10,
  },
  {
    key: "jd_part_time",
    name: "Part-time J.D.",
    pluralName: "Part-time J.D. programs",
    category: "jd_format",
    description:
      "The J.D. on a reduced course load, usually over four years. Schools with a part-time division report its students separately to the ABA.",
    abaRelationship: JD_APPROVAL,
    sortOrder: 20,
  },
  {
    key: "jd_evening",
    name: "Evening or weekend J.D.",
    pluralName: "Evening and weekend J.D. programs",
    category: "jd_format",
    description: "A part-time J.D. scheduled outside weekday working hours.",
    abaRelationship: JD_APPROVAL,
    sortOrder: 30,
  },
  {
    key: "jd_hybrid",
    name: "Hybrid J.D.",
    pluralName: "Hybrid J.D. programs",
    category: "jd_format",
    description: "A J.D. that combines periods on campus with online instruction.",
    abaRelationship:
      "A J.D. program delivered substantially by distance education requires the ABA Council's approval of that change. PreLaw Advisor takes distance-education status from the Council's published list.",
    sortOrder: 40,
  },
  {
    key: "jd_online",
    name: "Online J.D.",
    pluralName: "Online J.D. programs",
    category: "jd_format",
    description: "A J.D. delivered fully or almost fully online.",
    abaRelationship:
      "A J.D. program delivered substantially by distance education requires the ABA Council's approval of that change. PreLaw Advisor takes distance-education status from the Council's published list.",
    sortOrder: 50,
  },
  {
    key: "jd_accelerated",
    name: "Accelerated J.D.",
    pluralName: "Accelerated J.D. programs",
    category: "jd_format",
    description:
      "A J.D. completed in less than three years, or begun during the final undergraduate year (often called 3+3).",
    abaRelationship: JD_APPROVAL,
    sortOrder: 60,
  },
  {
    key: "joint_degree",
    name: "Joint degree",
    pluralName: "Joint and dual degrees",
    category: "joint_degree",
    description: "A J.D. pursued together with another degree, such as a J.D./M.B.A.",
    abaRelationship:
      "The J.D. portion is part of the school's approved J.D. program. The partner degree is governed by the institution that awards it and its own accreditor.",
    sortOrder: 100,
  },
  {
    key: "llm",
    name: "LL.M.",
    pluralName: "LL.M. programs",
    category: "post_jd",
    description:
      "Master of Laws: usually one year of advanced or specialized study for people who already hold a law degree.",
    abaRelationship: NON_JD,
    sortOrder: 110,
  },
  {
    key: "sjd_jsd",
    name: "S.J.D. / J.S.D.",
    pluralName: "S.J.D. and J.S.D. programs",
    category: "post_jd",
    description:
      "Doctor of Juridical Science: a research doctorate in law, generally for people preparing for academic careers.",
    abaRelationship: NON_JD,
    sortOrder: 120,
  },
  {
    key: "masters_legal_studies",
    name: "Master's in legal studies",
    pluralName: "Master's degrees in legal studies",
    category: "non_jd_masters",
    description:
      "A master's degree in law for non-lawyers, offered under names such as M.L.S., M.S.L., J.M. and M.J.",
    abaRelationship: NON_JD,
    sortOrder: 130,
  },
  {
    key: "certificate",
    name: "Certificate",
    pluralName: "Certificates",
    category: "certificate",
    description: "A credential awarded for completing a defined set of courses in a field.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 140,
  },
  {
    key: "concentration",
    name: "Concentration",
    pluralName: "Concentrations and specializations",
    category: "curricular",
    description:
      "A defined course of study within the J.D., also called a specialization, track, pathway or area of focus.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 150,
  },
  {
    key: "clinic",
    name: "Clinic",
    pluralName: "Clinics",
    category: "experiential",
    description:
      "Students represent real clients or work on real matters under faculty supervision, for credit.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 200,
  },
  {
    key: "externship",
    name: "Externship",
    pluralName: "Externships and field placements",
    category: "experiential",
    description:
      "Students work for credit in a court, agency, nonprofit or law office outside the school.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 210,
  },
  {
    key: "center_institute",
    name: "Center or institute",
    pluralName: "Centers and institutes",
    category: "center",
    description:
      "A research or program center that organizes teaching, scholarship and events in a field.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 250,
  },
  {
    key: "journal",
    name: "Journal",
    pluralName: "Journals and law reviews",
    category: "cocurricular",
    description: "A legal publication edited by students.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 300,
  },
  {
    key: "moot_court",
    name: "Moot court and trial advocacy",
    pluralName: "Moot court and trial advocacy programs",
    category: "cocurricular",
    description: "Programs in which students compete in simulated appellate argument or trials.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 310,
  },
  {
    key: "study_abroad",
    name: "Study abroad",
    pluralName: "Study abroad and exchange programs",
    category: "curricular",
    description: "Study for credit at a partner institution outside the United States.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 320,
  },
  {
    key: "other",
    name: "Other program",
    pluralName: "Other programs",
    category: "other",
    description: "A structured offering that fits no other type.",
    abaRelationship: NOT_REVIEWED,
    sortOrder: 900,
  },
];

export const PROGRAM_TYPE_KEYS = new Set(PROGRAM_TYPES.map((t) => t.key));

export function programType(key: string): ProgramTypeSeed | undefined {
  return PROGRAM_TYPES.find((t) => t.key === key);
}

// ── Joint-degree pairing normalization ──────────────────────────────────────

/** Partner degrees we recognise, keyed by their letters without punctuation. */
const DEGREES: Record<string, string> = {
  MBA: "M.B.A.",
  MPP: "M.P.P.",
  MPA: "M.P.A.",
  MPH: "M.P.H.",
  MSW: "M.S.W.",
  PHD: "Ph.D.",
  MA: "M.A.",
  MS: "M.S.",
  MSC: "M.S.",
  LLM: "LL.M.",
  MD: "M.D.",
  MDIV: "M.Div.",
  MED: "M.Ed.",
  MACC: "M.Acc.",
  MHA: "M.H.A.",
  MUP: "M.U.P.",
  MURP: "M.U.R.P.",
  MCRP: "M.C.R.P.",
  MLS: "M.L.S.",
  MLIS: "M.L.I.S.",
  MSLS: "M.S.L.S.",
  MEM: "M.E.M.",
  MF: "M.F.",
  MES: "M.E.S.",
  MTS: "M.T.S.",
  MPS: "M.P.S.",
  MIA: "M.I.A.",
  MSFS: "M.S.F.S.",
  MALD: "M.A.L.D.",
  MPAFF: "M.P.Aff.",
  MGA: "M.G.A.",
  MSPH: "M.S.P.H.",
  MHS: "M.H.S.",
  MBE: "M.B.E.",
  MSSP: "M.S.S.P.",
  MSED: "M.S.Ed.",
  MSN: "M.S.N.",
  DVM: "D.V.M.",
  PHARMD: "Pharm.D.",
  EDD: "Ed.D.",
  DRPH: "Dr.P.H.",
  MTAX: "M.Tax.",
  MST: "M.S.T.",
  MSA: "M.S.A.",
  MFA: "M.F.A.",
  MARCH: "M.Arch.",
  MENG: "M.Eng.",
  MPM: "M.P.M.",
  MPPA: "M.P.P.A.",
  MSF: "M.S.F.",
  MSBA: "M.S.B.A.",
  MSRE: "M.S.R.E.",
  MRED: "M.R.E.D.",
  MIM: "M.I.M.",
  MELP: "M.E.L.P.",
  MSEL: "M.S.E.L.",
  MSL: "M.S.L.",
  MJ: "M.J.",
  BA: "B.A.",
  BS: "B.S.",
};

const LETTERS = String.raw`(?:[A-Za-z]\.?){2,7}`;
const PAIR_RE = new RegExp(
  String.raw`\bJ\.?\s?D\.?\s?(?:\/|-|–|—|\band\b|&|\+)\s?(${LETTERS})(?![A-Za-z])|\b(${LETTERS})\s?(?:\/|-|–|—)\s?J\.?\s?D\.?(?![A-Za-z])`,
  "g",
);

/**
 * Find J.D. pairings named in a piece of text ("JD/MBA", "J.D.-M.P.H.", "MSW/JD") and
 * return them normalized ("J.D./M.B.A."). Only degrees in the known list are returned, so a
 * stray "JD/XYZ" never becomes a program.
 */
export function findDegreePairings(text: string): { pairing: string; partner: string }[] {
  const out = new Map<string, { pairing: string; partner: string }>();
  for (const m of text.matchAll(PAIR_RE)) {
    const raw = (m[1] ?? m[2] ?? "").replaceAll(".", "").toUpperCase();
    const partner = DEGREES[raw];
    if (!partner) continue;
    const bachelor = partner === "B.A." || partner === "B.S.";
    const pairing = bachelor ? `${partner}/J.D.` : `J.D./${partner}`;
    out.set(pairing, { pairing, partner });
  }
  return [...out.values()];
}

/** Normalize one pairing label, or null when it names no recognised partner degree. */
export function normalizeDegreePairing(label: string): string | null {
  return findDegreePairings(label)[0]?.pairing ?? null;
}
