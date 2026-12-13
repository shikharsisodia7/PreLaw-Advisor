/**
 * Bar admission requirements per jurisdiction: the field list, value shapes, plain-language
 * summaries, current-versus-announced timing, validation and coverage. Pure and client-safe.
 *
 * Values come from NCBE's Comprehensive Guide to Bar Admission Requirements (online charts at
 * reports.ncbex.org), read on the date stored with each fact. Summaries are written here from
 * the structured values; NCBE's own wording is not copied onto the site.
 */

export const BAR_FACT_FIELDS = [
  "exam_format",
  "mpre_validity",
  "education",
  "foreign_education",
  "admission_on_motion",
  "ube_transfer",
  "character_fitness",
  "nextgen_exam",
  "nextgen_transfer",
] as const;
export type BarFactField = (typeof BAR_FACT_FIELDS)[number];

export const BAR_FACT_LABELS: Record<BarFactField, string> = {
  exam_format: "Bar exam format",
  mpre_validity: "How long an MPRE score is accepted",
  education: "Legal education needed to sit the exam",
  foreign_education: "Applicants educated outside the U.S.",
  admission_on_motion: "Admission on motion (without an exam)",
  ube_transfer: "UBE score transfer",
  character_fitness: "Character and fitness",
  nextgen_exam: "NextGen bar exam",
  nextgen_transfer: "Transferred NextGen scores",
};

export type ExamFormatValue =
  | { format: "ube"; firstUbe: string | null }
  | {
      format: "non_ube";
      mbe: boolean | null;
      mee: boolean | null;
      mpt: boolean | null;
      local: boolean | null;
    };
export type MpreValidityValue = {
  rule: "time_limit" | "no_time_limit" | "not_required" | "see_remarks";
};
export type EducationValue = {
  abaOnly: boolean;
  alternatives: string[];
  additional: string[];
  seeRemarks: boolean;
};
export type ForeignEducationValue = {
  eligible: boolean;
  requirements: string[];
  llmAlone: boolean | null;
  seeRemarks: boolean;
};
export type MotionValue = {
  offered: "yes" | "no" | "limited";
  /** NCBE's wording of the practice requirement, e.g. "5 of past 7". */
  years: string | null;
  yearsRequired: number | null;
  yearsWindow: number | null;
  practiceIncludes: string[];
  abaGraduateRequired: boolean | null;
  reciprocity: boolean | null;
};
export type UbeTransferValue =
  | {
      accepts: true;
      minimumScore: number | null;
      minimumScoreLabel: string;
      maxAge: string | null;
      maxAgeMonths: number[];
      concurrent: boolean | null;
    }
  | { accepts: false; reason: "not_ube" };
export type CharacterFitnessValue = {
  separateEntity: boolean | null;
  approvedBeforeExam: boolean | null;
  publishedStandards: boolean | null;
  studentRegistration: boolean | null;
};
export type NextgenExamValue = {
  firstAdministration: string;
  minimumScore: number | null;
  minimumScoreLabel: string | null;
};
export type NextgenTransferValue = { acceptsFrom: string | null };

export type BarFactValue = {
  exam_format: ExamFormatValue;
  mpre_validity: MpreValidityValue;
  education: EducationValue;
  foreign_education: ForeignEducationValue;
  admission_on_motion: MotionValue;
  ube_transfer: UbeTransferValue;
  character_fitness: CharacterFitnessValue;
  nextgen_exam: NextgenExamValue;
  nextgen_transfer: NextgenTransferValue;
};

/** One fact as the seed stores it (before notes and review holds are applied). */
export type SeedFact<F extends BarFactField = BarFactField> = {
  code: string;
  field: F;
  value: BarFactValue[F];
  /** Key into the seed's `sources`. */
  source: string;
  /** Further charts the value also draws on (keys into `sources`). */
  alsoSources: string[];
  /** "YYYY-MM" when the fact takes effect in a given month (NextGen dates); null otherwise. */
  effectiveMonth: string | null;
  /** Fingerprint of NCBE's supplemental remarks for this jurisdiction on that chart. */
  remarkFingerprint: string | null;
};

export type SeedSource = { url: string; title: string; modifiedOn: string | null };
export type SeedGap = { code: string; field: BarFactField; reason: string };
export type BarRequirementsSeed = {
  version: string;
  retrievedOn: string;
  organization: string;
  sources: Record<string, SeedSource>;
  facts: SeedFact[];
  gaps: SeedGap[];
};

// ── wording ────────────────────────────────────────────────────────────────

const lowerFirst = (s: string) =>
  /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;

/** Alternatives: "a, b or c" (semicolons when an item has its own comma). */
function list(items: string[], conj: "or" | "and" = "or"): string {
  const xs = items.map(lowerFirst);
  if (xs.length <= 1) return xs.join("");
  const sep = xs.some((x) => x.includes(",")) ? "; " : ", ";
  return `${xs.slice(0, -1).join(sep)} ${conj} ${xs.at(-1)}`;
}

/** NCBE's conditions, which may be cumulative or alternative: listed without a conjunction. */
const conditions = (items: string[]) => items.map(lowerFirst).join("; ");

function yesNo(v: boolean | null, yes: string, no: string): string | null {
  if (v === null) return null;
  return v ? yes : no;
}

function examFormatSummary(v: ExamFormatValue): string {
  if (v.format === "ube") {
    const since = v.firstUbe ? ` since ${v.firstUbe}` : "";
    return `Uniform Bar Examination (UBE) jurisdiction${since}. A passing UBE score can be transferred to other UBE jurisdictions.`;
  }
  const parts = [
    v.mbe ? "the Multistate Bar Examination (MBE)" : null,
    v.mee ? "the Multistate Essay Examination (MEE)" : null,
    v.mpt ? "the Multistate Performance Test (MPT)" : null,
    v.local ? "questions it drafts itself" : null,
  ].filter((x): x is string => !!x);
  const unknown = v.mbe === null || v.mee === null || v.mpt === null;
  const includes = parts.length ? `, which includes ${list(parts, "and")}` : "";
  const note = unknown ? " NCBE does not say whether the exam uses the other NCBE components." : "";
  return `Not a UBE jurisdiction: it gives its own bar exam${includes}.${note}`;
}

function mpreValiditySummary(v: MpreValidityValue): string {
  switch (v.rule) {
    case "not_required":
      return "Not applicable: the MPRE is not required.";
    case "no_time_limit":
      return "NCBE reports no time limit on when the MPRE score must be earned.";
    case "time_limit":
      return "NCBE reports a time limit on when the MPRE score must be earned.";
    default:
      return "NCBE describes the rule in a supplemental remark.";
  }
}

function educationSummary(v: EducationValue): string {
  if (v.abaOnly)
    return "Only J.D. or LL.B. graduates of ABA-approved law schools may sit the bar exam.";
  const routes = v.alternatives.length ? ` Other routes NCBE lists: ${list(v.alternatives)}.` : "";
  const extra = v.additional.length
    ? ` Conditions NCBE lists for these routes: ${conditions(v.additional)}.`
    : "";
  const remark = v.seeRemarks ? " NCBE gives further detail in a supplemental remark." : "";
  return `Not limited to graduates of ABA-approved law schools.${routes}${extra}${remark}`;
}

function foreignSummary(v: ForeignEducationValue): string {
  if (!v.eligible)
    return "Graduates of foreign law schools are not eligible for admission by examination.";
  const reqs = v.requirements.length
    ? ` Conditions NCBE lists: ${conditions(v.requirements)}.`
    : "";
  const llm = yesNo(
    v.llmAlone,
    " An LL.M. or other graduate law degree from an ABA-approved law school is enough on its own to sit the exam.",
    " An LL.M. from an ABA-approved law school is not enough on its own.",
  );
  const remark = v.seeRemarks ? " NCBE gives further detail in a supplemental remark." : "";
  return `Graduates of foreign law schools can be eligible for admission by examination.${reqs}${llm ?? ""}${remark}`;
}

function motionSummary(v: MotionValue): string {
  if (v.offered === "no") return "Does not offer admission on motion.";
  const base =
    v.offered === "limited"
      ? "Admission on motion only on a limited basis"
      : "Offers admission on motion";
  const years = v.years ? ` with ${v.years.replace(/\bpast\b/, "the past")} years of practice` : "";
  const counts = v.practiceIncludes.length
    ? ` Practice that counts includes ${list(v.practiceIncludes, "and")}.`
    : "";
  const aba = yesNo(
    v.abaGraduateRequired,
    " Requires a degree from an ABA-approved law school.",
    " A degree from an ABA-approved law school is not required.",
  );
  const recip = yesNo(
    v.reciprocity,
    " Reciprocal: open only to lawyers from some or all jurisdictions that offer admission on motion.",
    " Not limited by reciprocity.",
  );
  return `${base}${years}.${counts}${aba ?? ""}${recip ?? ""}`;
}

function ubeTransferSummary(v: UbeTransferValue): string {
  if (!v.accepts)
    return "Not applicable: NCBE lists it as a non-UBE jurisdiction, and UBE score transfer is described only for UBE jurisdictions.";
  const min = v.minimumScoreLabel ? ` with a score of ${v.minimumScoreLabel} or higher` : "";
  const age = v.maxAge ? `, earned within ${v.maxAge.replaceAll(" / ", " or ")}` : "";
  const longer =
    v.maxAgeMonths.length > 1
      ? " The longer limit carries extra conditions (NCBE supplemental remark)."
      : "";
  const concurrent = yesNo(
    v.concurrent,
    " You may apply to transfer a score before you have earned it (concurrent application).",
    " Concurrent applications are not accepted.",
  );
  return `Accepts transferred UBE scores${min}${age}.${longer}${concurrent ?? ""}`;
}

function characterSummary(v: CharacterFitnessValue): string {
  const who = yesNo(
    v.separateEntity,
    "A separate body evaluates character and fitness.",
    "No separate body: character and fitness is part of the admitting authority's own review.",
  );
  const when = yesNo(
    v.approvedBeforeExam,
    "You must be approved before you sit the bar exam.",
    "Approval is not required before you sit the bar exam.",
  );
  const reg = v.studentRegistration ? "Law student registration is required." : null;
  const std = yesNo(
    v.publishedStandards,
    "Standards are published.",
    "NCBE reports no published standards.",
  );
  return [who, when, reg, std].filter(Boolean).join(" ");
}

function nextgenExamSummary(v: NextgenExamValue, announced: boolean): string {
  const score = v.minimumScoreLabel
    ? ` Minimum passing NextGen score: ${v.minimumScoreLabel}.`
    : " Minimum passing score not yet set (TBA).";
  return announced
    ? `First NextGen bar exam scheduled for ${v.firstAdministration}.${score}`
    : `First NextGen bar exam given ${v.firstAdministration}.${score}`;
}

function nextgenTransferSummary(v: NextgenTransferValue, announced: boolean): string {
  if (!v.acceptsFrom) return "Date it will accept transferred NextGen scores: not yet set (TBA).";
  return announced
    ? `Will accept transferred NextGen scores from ${v.acceptsFrom}.`
    : `Accepts transferred NextGen scores since ${v.acceptsFrom}.`;
}

/** The plain-language sentence shown for a fact. `announced` only changes NextGen tense. */
export function factSummary<F extends BarFactField>(
  field: F,
  value: BarFactValue[F],
  announced = false,
): string {
  switch (field) {
    case "exam_format":
      return examFormatSummary(value as ExamFormatValue);
    case "mpre_validity":
      return mpreValiditySummary(value as MpreValidityValue);
    case "education":
      return educationSummary(value as EducationValue);
    case "foreign_education":
      return foreignSummary(value as ForeignEducationValue);
    case "admission_on_motion":
      return motionSummary(value as MotionValue);
    case "ube_transfer":
      return ubeTransferSummary(value as UbeTransferValue);
    case "character_fitness":
      return characterSummary(value as CharacterFitnessValue);
    case "nextgen_exam":
      return nextgenExamSummary(value as NextgenExamValue, announced);
    default:
      return nextgenTransferSummary(value as NextgenTransferValue, announced);
  }
}

// ── timing ─────────────────────────────────────────────────────────────────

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

/** "July 2028" → "2028-07"; anything else → null. */
export function monthKey(label: string | null): string | null {
  const m = label ? /^([A-Z][a-z]+) (\d{4})$/.exec(label.trim()) : null;
  const i = m ? MONTHS.indexOf(m[1]!) : -1;
  return m && i >= 0 ? `${m[2]}-${String(i + 1).padStart(2, "0")}` : null;
}

/** "2028-07" → "July 2028". */
export function monthLabel(key: string): string {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1] ?? "?"} ${y}`;
}

/**
 * A fact is an announced future change while its effective month is still ahead of `today`
 * (a date-only string); everything else is a current rule.
 */
export function factTiming(effectiveMonth: string | null, today: string): "current" | "announced" {
  return effectiveMonth && effectiveMonth > today.slice(0, 7) ? "announced" : "current";
}

// ── validation ────────────────────────────────────────────────────────────

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const bool = (v: unknown) => typeof v === "boolean";
const boolOrNull = (v: unknown) => v === null || typeof v === "boolean";
const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string" && !!x);
const intIn = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

function examFormatProblem(v: Record<string, unknown>): string | null {
  if (v.format === "ube")
    return v.firstUbe === null || typeof v.firstUbe === "string" ? null : "firstUbe";
  return v.format === "non_ube" && [v.mbe, v.mee, v.mpt, v.local].every(boolOrNull)
    ? null
    : "format";
}

function educationProblem(v: Record<string, unknown>): string | null {
  if (!(bool(v.abaOnly) && strings(v.alternatives) && strings(v.additional) && bool(v.seeRemarks)))
    return "shape";
  return v.abaOnly && (v.alternatives as string[]).length ? "ABA-only with alternatives" : null;
}

const VALUE_CHECKS: { [F in BarFactField]: (v: Record<string, unknown>) => string | null } = {
  exam_format: examFormatProblem,
  mpre_validity: (v) =>
    ["time_limit", "no_time_limit", "not_required", "see_remarks"].includes(v.rule as string)
      ? null
      : "rule",
  education: educationProblem,
  foreign_education: (v) =>
    bool(v.eligible) && strings(v.requirements) && boolOrNull(v.llmAlone) && bool(v.seeRemarks)
      ? null
      : "shape",
  admission_on_motion: (v) => {
    if (!["yes", "no", "limited"].includes(v.offered as string)) return "offered";
    if (v.offered === "no" && v.years !== null) return "years without motion";
    if (v.yearsRequired !== null && !intIn(v.yearsRequired, 1, 15)) return "yearsRequired";
    if (v.yearsWindow !== null && !intIn(v.yearsWindow, 1, 20)) return "yearsWindow";
    if (
      typeof v.yearsRequired === "number" &&
      typeof v.yearsWindow === "number" &&
      v.yearsWindow < v.yearsRequired
    )
      return "window shorter than requirement";
    return strings(v.practiceIncludes) &&
      boolOrNull(v.abaGraduateRequired) &&
      boolOrNull(v.reciprocity)
      ? null
      : "shape";
  },
  ube_transfer: (v) => {
    if (v.accepts === false) return v.reason === "not_ube" ? null : "reason";
    if (v.accepts !== true) return "accepts";
    if (v.minimumScore !== null && !intIn(v.minimumScore, 240, 300)) return "minimumScore";
    if (!Array.isArray(v.maxAgeMonths) || !v.maxAgeMonths.every((m) => intIn(m, 6, 120)))
      return "maxAgeMonths";
    return boolOrNull(v.concurrent) ? null : "concurrent";
  },
  character_fitness: (v) =>
    [v.separateEntity, v.approvedBeforeExam, v.publishedStandards, v.studentRegistration].every(
      boolOrNull,
    )
      ? null
      : "shape",
  nextgen_exam: (v) =>
    monthKey(v.firstAdministration as string) &&
    (v.minimumScore === null || intIn(v.minimumScore, 500, 750))
      ? null
      : "shape",
  nextgen_transfer: (v) =>
    v.acceptsFrom === null || monthKey(v.acceptsFrom as string) ? null : "acceptsFrom",
};

/** Problems with the seed's cited sources. */
function sourceProblems(sources: BarRequirementsSeed["sources"]): string[] {
  const problems: string[] = [];
  for (const [key, s] of Object.entries(sources)) {
    if (!/^https:\/\/[^\s/]+\//.test(s.url)) problems.push(`source ${key}: URL must be https`);
    if (!s.title.trim()) problems.push(`source ${key}: title missing`);
    if (s.modifiedOn !== null && !DATE.test(s.modifiedOn))
      problems.push(`source ${key}: modifiedOn must be YYYY-MM-DD`);
  }
  return problems;
}

/** Problems with one fact; `seen` collects the `CODE:field` keys read so far. */
function factProblems(
  f: BarRequirementsSeed["facts"][number],
  seed: BarRequirementsSeed,
  knownCodes: Set<string>,
  seen: Set<string>,
): string[] {
  const problems: string[] = [];
  const id = `${f.code}:${f.field}`;
  if (!knownCodes.has(f.code)) problems.push(`${id}: unknown jurisdiction`);
  if (!(BAR_FACT_FIELDS as readonly string[]).includes(f.field))
    problems.push(`${id}: unknown field`);
  if (seen.has(id)) problems.push(`${id}: duplicate fact`);
  seen.add(id);
  for (const k of [f.source, ...f.alsoSources])
    if (!seed.sources[k]) problems.push(`${id}: unknown source ${k}`);
  if (f.effectiveMonth !== null && !MONTH.test(f.effectiveMonth))
    problems.push(`${id}: effectiveMonth must be YYYY-MM`);
  const check = VALUE_CHECKS[f.field as BarFactField];
  const bad = check ? check(f.value as unknown as Record<string, unknown>) : "field";
  if (bad) problems.push(`${id}: invalid value (${bad})`);
  return problems;
}

/** Seed problems; an empty list means the seed may be published. */
export function validateBarSeed(seed: BarRequirementsSeed, knownCodes: Set<string>): string[] {
  const problems: string[] = [];
  if (!DATE.test(seed.retrievedOn)) problems.push("retrievedOn must be YYYY-MM-DD");
  problems.push(...sourceProblems(seed.sources));
  const seen = new Set<string>();
  for (const f of seed.facts) problems.push(...factProblems(f, seed, knownCodes, seen));
  for (const g of seed.gaps) {
    const id = `${g.code}:${g.field}`;
    if (seen.has(id)) problems.push(`${id}: listed both as a fact and as a gap`);
    if (!g.reason.trim()) problems.push(`${id}: gap without a reason`);
  }
  return problems;
}

// ── coverage ──────────────────────────────────────────────────────────────

export type FieldCoverage = {
  field: BarFactField;
  withValue: number;
  missing: { code: string; reason: string }[];
};

/**
 * How many jurisdictions have a published value for each field, and why the rest do not.
 * `published` holds `CODE:field` keys; `held` maps keys awaiting review to their reason.
 */
export function barFactCoverage(
  codes: string[],
  published: Set<string>,
  gaps: SeedGap[],
  held: Map<string, string> = new Map(),
): FieldCoverage[] {
  const reason = new Map(gaps.map((g) => [`${g.code}:${g.field}`, g.reason]));
  return BAR_FACT_FIELDS.map((field) => {
    const missing: FieldCoverage["missing"] = [];
    let withValue = 0;
    for (const code of codes) {
      const key = `${code}:${field}`;
      if (published.has(key)) withValue++;
      else
        missing.push({
          code,
          reason: held.has(key)
            ? `Awaiting review: ${held.get(key)}`
            : (reason.get(key) ?? "Not in the seed"),
        });
    }
    return { field, withValue, missing };
  });
}
