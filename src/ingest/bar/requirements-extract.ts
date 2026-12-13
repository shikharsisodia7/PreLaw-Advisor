import { BAR_JURISDICTIONS, NCBE_ORG } from "@/lib/bar/catalog";
import {
  BAR_FACT_FIELDS,
  monthKey,
  type BarFactField,
  type BarFactValue,
  type BarRequirementsSeed,
  type SeedFact,
  type SeedGap,
  type SeedSource,
} from "@/lib/bar/requirements";
import { asciiLower, skipSpace } from "@/lib/linear-text";
import { remarkFingerprint, tableRecords, type ParsedChart } from "./comp-guide";

/**
 * Turns parsed Comprehensive Guide charts into structured bar admission facts. Only the main
 * tables are read as values; supplemental remarks are fingerprinted (so a later check notices a
 * change) and summarized by hand in `src/lib/bar/requirements-notes.ts`.
 */

export const COMP_GUIDE_BASE = "https://reports.ncbex.org/charts";

/** The charts used, and what each supplies. */
export const COMP_GUIDE_CHARTS = {
  "chart-1": "law student registration",
  "chart-2": "character and fitness",
  "chart-3": "domestic legal education",
  "chart-4": "foreign legal education",
  "chart-5": "UBE jurisdictions: first UBE, minimum score, score transfer",
  "chart-6": "UBE jurisdictions: MPRE time limits",
  "chart-9": "non-UBE jurisdictions: exam components",
  "chart-10": "non-UBE jurisdictions: MPRE time limits",
  "chart-14": "admission on motion: years and definition of practice",
  "chart-15": "admission on motion: ABA degree and reciprocity",
  "chart-17": "NextGen bar exam dates and scores",
} as const;
export type ChartKey = keyof typeof COMP_GUIDE_CHARTS;
export const chartUrl = (key: ChartKey) => `${COMP_GUIDE_BASE}/${key}/`;

const NAME_TO_CODE = new Map(BAR_JURISDICTIONS.map((j) => [j.name.toLowerCase(), j.code]));

const DASH = /^[—–-]?$/;
const REMARK = /\(?see (suppl\.|supplemental) remarks\)?/i;

/** "Yes" → true, "No" → false, "—" or anything qualified → null. */
export function yesNoCell(s: string | undefined): boolean | null {
  const t = (s ?? "").trim();
  if (/^yes$/i.test(t)) return true;
  if (/^no$/i.test(t)) return false;
  return null;
}

/**
 * Every number followed by a unit, in months: what `/(\d+)\s*(months?|years?)/gi` finds, read
 * once. A match can only start where a run of digits starts, and only the whole run can be
 * followed by the unit, so each run is tried once.
 */
export function unitDurations(s: string): number[] {
  const lower = asciiLower(s);
  const out: number[] = [];
  for (const m of s.matchAll(/\d+/g)) {
    const unit = skipSpace(s, m.index + m[0].length);
    if (lower.startsWith("month", unit)) out.push(Number(m[0]));
    else if (lower.startsWith("year", unit)) out.push(Number(m[0]) * 12);
  }
  return out;
}

/** "36 months" → [36]; "5 years" → [60]; "3 years / 5 years" → [36, 60]; "—" → []. */
export function durationMonths(s: string): number[] {
  const out = unitDurations(s);
  if (!out.length) {
    // "2 years/5 years" written with one unit at the end, e.g. "3/5 years".
    const m = /^(\d+)\s*\/\s*(\d+)\s*(months?|years?)$/i.exec(s.trim());
    if (m) {
      const k = /^y/i.test(m[3]!) ? 12 : 1;
      out.push(Number(m[1]) * k, Number(m[2]) * k);
    }
  }
  return out;
}

/** "5 of past 7" → {5, 7}; "3" → {3, null}; "3 of the 5 years preceding …" → {3, 5}. */
export function motionYears(s: string): { required: number | null; window: number | null } {
  const m = /^(\d+)(?:\s+of\s+(?:the\s+)?(?:past\s+)?(\d+))?/i.exec(s.trim());
  if (!m) return { required: null, window: null };
  return { required: Number(m[1]), window: m[2] ? Number(m[2]) : null };
}

/**
 * Split one of NCBE's category lists into items. Semicolons always separate; commas separate
 * only when every piece is a short category label, so a sentence with a comma stays whole.
 */
export function splitCategories(s: string): { items: string[]; seeRemarks: boolean } {
  const seeRemarks = REMARK.test(s);
  const text = s.replace(REMARK, "").trim();
  if (DASH.test(text)) return { items: [], seeRemarks };
  const tidy = (x: string) =>
    x
      .trim()
      .replace(/^or\s+/i, "")
      .replace(/[.;,]$/, "")
      .replaceAll("gov't", "government")
      .replaceAll("gov’t", "government")
      .trim();
  if (text.includes(";")) return { items: text.split(";").map(tidy).filter(Boolean), seeRemarks };
  const pieces = text.split(/,\s+/).map(tidy).filter(Boolean);
  const short = pieces.every((p) => p.split(/\s+/).length <= 8 && !/^or\b/i.test(p));
  return { items: short ? pieces : [tidy(text)], seeRemarks };
}

type Rec = Record<string, string>;
const col = (r: Rec, re: RegExp): string => {
  const k = Object.keys(r).find((h) => re.test(h));
  return k ? (r[k] ?? "").trim() : "";
};

export type ExtractProblem = { chart: string; message: string };
export type ExtractResult = BarRequirementsSeed & { problems: ExtractProblem[] };

type Charts = Partial<Record<ChartKey, ParsedChart>>;

/** Rows of a chart keyed by jurisdiction code; unknown names are reported. */
function byCode(charts: Charts, key: ChartKey, problems: ExtractProblem[]): Map<string, Rec> {
  const out = new Map<string, Rec>();
  const table = charts[key]?.table;
  if (!table) {
    if (charts[key]) problems.push({ chart: key, message: "no table found" });
    return out;
  }
  for (const r of tableRecords(table)) {
    const name = col(r, /jurisdiction/i);
    const code = NAME_TO_CODE.get(name.toLowerCase());
    if (!code) problems.push({ chart: key, message: `unknown jurisdiction "${name}"` });
    else out.set(code, r);
  }
  return out;
}

/** Records one fact for a jurisdiction (the remark fingerprint comes from the source chart). */
type AddFact = <F extends BarFactField>(
  code: string,
  field: F,
  source: ChartKey,
  value: BarFactValue[F],
  effectiveMonth?: string | null,
  alsoSources?: ChartKey[],
) => void;

/** What each requirement reader needs: the chart rows by code, and where facts and gaps go. */
type Extraction = {
  rows: Record<ChartKey, Map<string, Rec>>;
  add: AddFact;
  gap: (code: string, field: BarFactField, reason: string) => void;
};

/** Exam format and UBE score transfer (Charts 5 and 9). */
function readExamFormat({ rows, add, gap }: Extraction, code: string): void {
  const ube = rows["chart-5"].get(code);
  const nonUbe = rows["chart-9"].get(code);
  if (ube) {
    const first = col(ube, /first ube/i);
    add(code, "exam_format", "chart-5", {
      format: "ube",
      firstUbe: monthKey(first) ? first : null,
    });
    const label = col(ube, /minimum passing ube/i)
      .replace(REMARK, "")
      .trim();
    const age = col(ube, /time limit/i);
    add(code, "ube_transfer", "chart-5", {
      accepts: true,
      minimumScore: /^\d+$/.test(label) ? Number(label) : null,
      minimumScoreLabel: label,
      maxAge: DASH.test(age) ? null : age.replace(REMARK, "").trim(),
      maxAgeMonths: durationMonths(age),
      concurrent: yesNoCell(col(ube, /concurrent/i)),
    });
  } else if (nonUbe) {
    const local = col(nonUbe, /jurisdiction-drafted/i)
      .replace(REMARK, "")
      .trim();
    add(code, "exam_format", "chart-9", {
      format: "non_ube",
      mbe: yesNoCell(col(nonUbe, /\(MBE\)/)),
      mee: yesNoCell(col(nonUbe, /\(MEE\)/)),
      mpt: yesNoCell(col(nonUbe, /\(MPT\)/)),
      local: yesNoCell(local),
    });
    add(code, "ube_transfer", "chart-9", { accepts: false, reason: "not_ube" }, null, ["chart-5"]);
  } else {
    gap(code, "exam_format", "Not listed in NCBE Chart 5 (UBE) or Chart 9 (non-UBE).");
    gap(code, "ube_transfer", "Not listed in NCBE Chart 5 (UBE) or Chart 9 (non-UBE).");
  }
}

/** MPRE time limits, from Chart 6 for UBE jurisdictions and Chart 10 for the others. */
function readMpre({ rows, add, gap }: Extraction, code: string): void {
  const mpreKey: ChartKey = rows["chart-5"].get(code) ? "chart-6" : "chart-10";
  const mpre = rows[mpreKey].get(code);
  const limit = mpre ? col(mpre, /time parameters/i) : "";
  if (!mpre) gap(code, "mpre_validity", `Not listed in NCBE ${mpreKey.replace("-", " ")}.`);
  else if (/not required/i.test(limit))
    add(code, "mpre_validity", mpreKey, { rule: "not_required" });
  else if (yesNoCell(limit) !== null)
    add(code, "mpre_validity", mpreKey, {
      rule: yesNoCell(limit) ? "time_limit" : "no_time_limit",
    });
  else if (REMARK.test(limit)) add(code, "mpre_validity", mpreKey, { rule: "see_remarks" });
  else gap(code, "mpre_validity", `Unreadable cell "${limit}" in NCBE ${mpreKey}.`);
}

/** Domestic legal education (Chart 3). */
function readEducation({ rows, add, gap }: Extraction, code: string): void {
  const edu = rows["chart-3"].get(code);
  const abaOnly = edu ? yesNoCell(col(edu, /^is eligibility/i)) : null;
  if (edu && abaOnly !== null) {
    const alt = splitCategories(col(edu, /other means/i));
    const extra = splitCategories(col(edu, /additional requirements/i));
    add(code, "education", "chart-3", {
      abaOnly,
      alternatives: abaOnly ? [] : alt.items,
      additional: abaOnly ? [] : extra.items,
      seeRemarks: alt.seeRemarks || extra.seeRemarks,
    });
  } else gap(code, "education", "Not listed, or unreadable, in NCBE Chart 3.");
}

/** Foreign legal education (Chart 4). */
function readForeignEducation({ rows, add, gap }: Extraction, code: string): void {
  const foreign = rows["chart-4"].get(code);
  const eligible = foreign ? yesNoCell(col(foreign, /^are graduates/i)) : null;
  if (foreign && eligible !== null) {
    const reqs = splitCategories(col(foreign, /additional requirements/i));
    add(code, "foreign_education", "chart-4", {
      eligible,
      requirements: eligible ? reqs.items : [],
      llmAlone: yesNoCell(col(foreign, /LLM/)),
      seeRemarks: reqs.seeRemarks,
    });
  } else gap(code, "foreign_education", "Not listed, or unreadable, in NCBE Chart 4.");
}

/** Chart 14's answer to whether a jurisdiction admits on motion, or null when unreadable. */
function motionOffered(cell: string): "yes" | "limited" | "no" | null {
  if (/^yes$/i.test(cell)) return "yes";
  if (/limited basis/i.test(cell)) return "limited";
  if (/^no$/i.test(cell)) return "no";
  return null;
}

/** Admission on motion (Charts 14 and 15). Nothing else is read where it is not offered. */
function readMotion({ rows, add, gap }: Extraction, code: string): void {
  const motion = rows["chart-14"].get(code);
  const motion2 = rows["chart-15"].get(code);
  const offered = motion ? motionOffered(col(motion, /provide for admission on motion/i)) : null;
  if (!motion || !offered) {
    gap(code, "admission_on_motion", "Not listed, or unreadable, in NCBE Chart 14.");
    return;
  }
  if (offered === "no") {
    add(
      code,
      "admission_on_motion",
      "chart-14",
      {
        offered,
        years: null,
        yearsRequired: null,
        yearsWindow: null,
        practiceIncludes: [],
        abaGraduateRequired: null,
        reciprocity: null,
      },
      null,
      [],
    );
    return;
  }
  const yearsCell = col(motion, /number of years/i);
  const years = DASH.test(yearsCell) ? null : yearsCell;
  const parsed = years ? motionYears(years) : { required: null, window: null };
  add(
    code,
    "admission_on_motion",
    "chart-14",
    {
      offered,
      years,
      yearsRequired: parsed.required,
      yearsWindow: parsed.window,
      practiceIncludes: splitCategories(col(motion, /definition of practice/i)).items,
      abaGraduateRequired: motion2 ? yesNoCell(col(motion2, /graduate of an ABA/i)) : null,
      reciprocity: motion2 ? yesNoCell(col(motion2, /reciprocity/i)) : null,
    },
    null,
    ["chart-15"],
  );
}

/** Character and fitness (Chart 2), with law student registration from Chart 1. */
function readCharacterFitness({ rows, add, gap }: Extraction, code: string): void {
  const cf = rows["chart-2"].get(code);
  const reg = rows["chart-1"].get(code);
  if (!cf) {
    gap(code, "character_fitness", "Not listed in NCBE Chart 2.");
    return;
  }
  add(
    code,
    "character_fitness",
    "chart-2",
    {
      separateEntity: yesNoCell(col(cf, /separate entity/i)),
      approvedBeforeExam: yesNoCell(col(cf, /approved for character/i)),
      publishedStandards: yesNoCell(col(cf, /published character/i)),
      studentRegistration: reg ? yesNoCell(col(reg, /registration of law students/i)) : null,
    },
    null,
    reg ? ["chart-1"] : [],
  );
}

/** NextGen bar exam: announced first administration, score and transfers (Chart 17). */
function readNextGen({ rows, add, gap }: Extraction, code: string): void {
  const ng = rows["chart-17"].get(code);
  if (!ng) {
    const reason = "Not listed in NCBE Chart 17 (NextGen bar exam jurisdictions).";
    gap(code, "nextgen_exam", reason);
    gap(code, "nextgen_transfer", reason);
    return;
  }
  const first = col(ng, /first nextgen/i);
  const scoreCell = col(ng, /minimum passing nextgen/i);
  const score = /^tba$/i.test(scoreCell) || DASH.test(scoreCell) ? null : scoreCell;
  if (monthKey(first))
    add(
      code,
      "nextgen_exam",
      "chart-17",
      {
        firstAdministration: first,
        minimumScore: score && /^\d+$/.test(score) ? Number(score) : null,
        minimumScoreLabel: score,
      },
      monthKey(first),
    );
  else gap(code, "nextgen_exam", `NCBE Chart 17 gives the first NextGen date as "${first}".`);
  const from = col(ng, /accepting transferred/i);
  if (/^tba$/i.test(from)) add(code, "nextgen_transfer", "chart-17", { acceptsFrom: null });
  else if (monthKey(from))
    add(code, "nextgen_transfer", "chart-17", { acceptsFrom: from }, monthKey(from));
  else gap(code, "nextgen_transfer", "NCBE Chart 17 shows no date (—).");
}

/** Each requirement, read in this order for every jurisdiction. */
const READERS = [
  readExamFormat,
  readMpre,
  readEducation,
  readForeignEducation,
  readMotion,
  readCharacterFitness,
  readNextGen,
];

/** Extract facts and gaps from whichever charts were parsed. */
export function extractBarRequirements(
  charts: Charts,
  retrievedOn: string,
  version = retrievedOn,
): ExtractResult {
  const problems: ExtractProblem[] = [];
  const facts: SeedFact[] = [];
  const gaps: SeedGap[] = [];
  const sources: Record<string, SeedSource> = {};
  for (const key of Object.keys(COMP_GUIDE_CHARTS) as ChartKey[]) {
    const c = charts[key];
    if (c) sources[key] = { url: chartUrl(key), title: c.title, modifiedOn: c.modifiedOn };
  }
  const rows = Object.fromEntries(
    (Object.keys(COMP_GUIDE_CHARTS) as ChartKey[]).map((k) => [k, byCode(charts, k, problems)]),
  ) as Record<ChartKey, Map<string, Rec>>;
  const nameOf = new Map(BAR_JURISDICTIONS.map((j) => [j.code, j.name]));

  const add: AddFact = (code, field, source, value, effectiveMonth = null, alsoSources = []) => {
    facts.push({
      code,
      field,
      value,
      source,
      alsoSources: alsoSources.filter((k) => sources[k]),
      effectiveMonth,
      remarkFingerprint: remarkFingerprint(charts[source]?.remarks ?? [], nameOf.get(code) ?? ""),
    } as SeedFact);
  };
  const gap = (code: string, field: BarFactField, reason: string) => {
    gaps.push({ code, field, reason });
  };

  const extraction: Extraction = { rows, add, gap };
  for (const { code } of BAR_JURISDICTIONS) for (const read of READERS) read(extraction, code);

  const order = new Map(BAR_FACT_FIELDS.map((f, i) => [f, i]));
  const sort = <T extends { code: string; field: BarFactField }>(xs: T[]) =>
    xs.toSorted(
      (a, b) => a.code.localeCompare(b.code) || order.get(a.field)! - order.get(b.field)!,
    );
  return {
    version,
    retrievedOn,
    organization: NCBE_ORG,
    sources,
    facts: sort(facts),
    gaps: sort(gaps),
    problems,
  };
}
