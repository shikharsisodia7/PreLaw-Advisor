/**
 * Deterministic extractors for law-school admissions pages.
 *
 * Every finding carries the verbatim sentence it came from (`evidence`) and a confidence.
 * Findings are CANDIDATES: the admissions job never publishes them directly — they enter the
 * admin review queue, where a reviewer compares the evidence with the linked source page.
 * Extractors return nothing rather than guessing: a date without a year is reported with
 * `year: null`, never with an inferred year.
 */

import { replaceTags } from "@/lib/linear-text";

export const PARSER_VERSION_ADMISSIONS = "admissions-generic-v1";

export type Finding<T> = { value: T; evidence: string; confidence: number };

export type DeadlineFinding = {
  kind:
    | "application_open"
    | "priority"
    | "regular"
    | "final"
    | "early_decision"
    | "early_decision_2"
    | "scholarship"
    | "financial_aid"
    | "seat_deposit";
  label: string;
  month: number;
  day: number;
  year: number | null;
  binding: boolean | null;
};

export type AdmissionsFindings = {
  applicationFee: Finding<number>[];
  feeWaiver: Finding<string>[];
  deadlines: Finding<DeadlineFinding>[];
  greAccepted: Finding<boolean>[];
  jdNextAccepted: Finding<boolean>[];
  lsatRequiredOrAccepted: Finding<boolean>[];
  recommendations: Finding<{ required: number | null; max: number | null }>[];
  personalStatementPages: Finding<number>[];
  resumeRequired: Finding<boolean>[];
  casRequired: Finding<boolean>[];
  earlyDecision: Finding<{ binding: boolean | null }>[];
  interviews: Finding<string>[];
  rolling: Finding<boolean>[];
  optionalEssays: Finding<string>[];
};

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  "1": 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
};

const ENTITY_TEXT: Record<string, string> = {
  "&nbsp;": " ",
  "&#160;": " ",
  "&amp;": "&",
  "&#8217;": "'",
  "&rsquo;": "'",
  "&#39;": "'",
  "&#8211;": "–",
  "&ndash;": "–",
  "&#8212;": "—",
  "&mdash;": "—",
  "&quot;": '"',
  "&#8220;": '"',
  "&#8221;": '"',
  "&ldquo;": '"',
  "&rdquo;": '"',
};
/** One pass, so "&amp;lt;" decodes to "&lt;" (never "<"). Other named entities become a space. */
function decodeEntity(m: string): string {
  return ENTITY_TEXT[m] ?? (/^&[a-z]+;$/.test(m) ? " " : m);
}

/** Visible text from HTML, one block per line, scripts/styles/nav removed. */
export function htmlToText(html: string): string {
  const blocks = html
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1(?:\s[^>]*)?>/gi, " ")
    .replace(/<(nav|header|footer)\b[\s\S]*?<\/\1(?:\s[^>]*)?>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    // A line break in the source is only whitespace; the blocks below decide the lines.
    .replace(/[\r\n]+/g, " ")
    .replace(
      /<(br|\/p|\/li|\/div|\/h\d|\/tr|\/td|\/th|\/section|\/article|\/dt|\/dd)\b[^>]*>/gi,
      "\n",
    );
  return replaceTags(blocks, " ")
    .replace(/&(?:#\d+|[a-z]+);/g, decodeEntity)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0)
    .join("\n");
}

const MONTH_WORDS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
/** A line that is nothing but a date ("APRIL 1", "Monday, December 7, 2026", "Feb. 1"). */
const DATE_ONLY_LINE = new RegExp(
  String.raw`^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?\s+)?(?:${MONTH_WORDS})\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\.?\*?$`,
  "i",
);
const isDateLine = (l: string | undefined) => l !== undefined && DATE_ONLY_LINE.test(l.trim());

/**
 * Keep a date with the words it belongs to when a page prints them as separate blocks. Two
 * layouts are common on deadline pages, and both lose the date when text is split into
 * sentences:
 *  - a label ending in a colon, then the date ("Priority application date:" / "March 1"), or
 *    a table row whose cells were split ("Applications open:" / "— September 1");
 *  - a date heading, then what it is for, with "+" lines adding more items for the same date
 *    ("APRIL 1" / "+ General Admission priority deadline." / "+ FAFSA priority deadline.").
 * The joined line ("label: date", or "date — item") prints both, so a reviewer can cite one
 * sentence for the label and its date. Nothing is added that the page does not print.
 */
export function joinDateLines(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const next = lines[i + 1];
    // A table cell carried over as "— September 1" belongs to the label before it, too.
    const cell = next?.trim().startsWith("— ") ? next.trim().slice(2) : null;
    if (line.trimEnd().endsWith(":") && (cell || isDateLine(next))) {
      out.push(`${line} ${cell ?? next!.trim()}`);
      i++;
    } else if (
      isDateLine(line) &&
      next?.trim() &&
      !isDateLine(next) &&
      !next.trim().endsWith(":")
    ) {
      const date = line.trim().replace(/\.$/, "");
      out.push(`${date} — ${next.trim()}`);
      i++;
      while (lines[i + 1]?.trim().startsWith("+")) out.push(`${date} — ${lines[++i]!.trim()}`);
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

/** Split text into sentence-sized chunks (lines, further split on sentence punctuation). */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    for (const s of line.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
      const t = s.trim();
      if (t.length >= 8 && t.length <= 600) out.push(t);
    }
  }
  return out;
}

const DATE_RE = new RegExp(
  String.raw`\b(?:(${Object.keys(MONTHS).join("|")})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?|(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?)\b`,
  "gi",
);

/** A numeric date's year: two digits are read as 20xx. */
function numericYear(raw: string | undefined): number | null {
  if (!raw) return null;
  return raw.length === 2 ? 2000 + Number(raw) : Number(raw);
}

function dateParts(m: RegExpMatchArray): { month: number; day: number; year: number | null } {
  if (m[1]) {
    return {
      month: MONTHS[m[1].toLowerCase()]!,
      day: Number(m[2]),
      year: m[3] ? Number(m[3]) : null,
    };
  }
  return { month: Number(m[4]), day: Number(m[5]), year: numericYear(m[6]) };
}

export function findDates(
  s: string,
): { month: number; day: number; year: number | null; index: number }[] {
  const out: { month: number; day: number; year: number | null; index: number }[] = [];
  for (const m of s.matchAll(DATE_RE)) {
    const { month, day, year } = dateParts(m);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    if (year !== null && (year < 2000 || year > 2100)) continue;
    out.push({ month, day, year, index: m.index ?? 0 });
  }
  return out;
}

/** false for "non-binding", true for "binding", null when neither is said. */
function bindingOf(t: string): boolean | null {
  if (/\bnon-?binding\b/.test(t)) return false;
  return /\bbinding\b/.test(t) ? true : null;
}

function classifyDeadline(
  s: string,
): { kind: DeadlineFinding["kind"]; label: string; binding: boolean | null } | null {
  const t = s.toLowerCase();
  const binding = bindingOf(t);
  if (/early decision ii|early decision 2|ed ?ii\b/.test(t))
    return { kind: "early_decision_2", label: "Early Decision II", binding };
  if (/early decision|\bed deadline/.test(t))
    return { kind: "early_decision", label: "Early Decision", binding };
  if (/priority (application )?deadline|priority consideration|apply by .* priority/.test(t))
    return { kind: "priority", label: "Priority deadline", binding: null };
  if (/scholarship/.test(t) && /deadline|by/.test(t))
    return { kind: "scholarship", label: "Scholarship deadline", binding: null };
  if (/fafsa|financial aid/.test(t) && /deadline|by|priority/.test(t))
    return { kind: "financial_aid", label: "Financial aid deadline", binding: null };
  if (/seat deposit|enrollment deposit|deposit (is )?due/.test(t))
    return { kind: "seat_deposit", label: "Seat deposit", binding: null };
  if (
    /application (opens|will open|becomes available)|applications? (open|available) (on|beginning)/.test(
      t,
    )
  )
    return { kind: "application_open", label: "Application opens", binding: null };
  if (/final (application )?deadline|last day to apply/.test(t))
    return { kind: "final", label: "Final deadline", binding: null };
  if (
    new RegExp(
      [
        "(application|regular|filing) deadline",
        "deadline (to|for) (apply|submit|applications?)",
        "applications? (are |is )?due",
        "must be (submitted|received) by",
        "deadline is",
      ].join("|"),
    ).test(t)
  )
    return { kind: "regular", label: "Application deadline", binding: null };
  return null;
}

function snippet(s: string): string {
  return s.length > 400 ? `${s.slice(0, 397)}…` : s;
}

function unique<T>(items: Finding<T>[]): Finding<T>[] {
  const seen = new Set<string>();
  return items.filter((f) => {
    const k = JSON.stringify(f.value);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function scanFee(f: AdmissionsFindings, s: string, t: string, ev: string) {
  // Application fee.
  if (/application fee/.test(t)) {
    if (
      /\bno application fee\b|application fee (is )?(waived for all|not required)|there is no (application )?fee|free to apply/.test(
        t,
      )
    ) {
      f.applicationFee.push({ value: 0, evidence: ev, confidence: 0.85 });
    } else {
      const m = new RegExp(
        [
          String.raw`application fee[^.$]{0,60}?\$\s?(\d{1,3})(?:\.00)?\b`,
          String.raw`\$\s?(\d{1,3})(?:\.00)?\s+(?:non-?refundable\s+)?application fee`,
        ].join("|"),
        "i",
      ).exec(s);
      const amt = m ? Number(m[1] ?? m[2]) : null;
      if (amt !== null && amt >= 0 && amt <= 250)
        f.applicationFee.push({ value: amt, evidence: ev, confidence: 0.8 });
    }
    if (/fee waiver/.test(t)) f.feeWaiver.push({ value: ev, evidence: ev, confidence: 0.7 });
  } else if (/fee waiver/.test(t)) f.feeWaiver.push({ value: ev, evidence: ev, confidence: 0.6 });
}

function scanDeadlines(f: AdmissionsFindings, s: string, ev: string) {
  // Deadlines.
  const dates = findDates(s);
  if (dates.length > 0 && dates.length <= 3) {
    const cls = classifyDeadline(s);
    if (cls) {
      for (const d of dates.slice(0, cls.kind === "regular" ? 1 : 2)) {
        f.deadlines.push({
          value: { ...cls, month: d.month, day: d.day, year: d.year },
          evidence: ev,
          confidence: d.year ? 0.75 : 0.55,
        });
      }
    }
  }
}

function scanTests(f: AdmissionsFindings, s: string, t: string, ev: string) {
  // Tests.
  if (/\bgre\b/.test(t)) {
    if (
      /(do(es)? not|will not|cannot|can't|doesn't|no longer) accept(s)? (the )?gre|gre (is|scores are) not accepted/.test(
        t,
      )
    ) {
      f.greAccepted.push({ value: false, evidence: ev, confidence: 0.8 });
    } else if (
      new RegExp(
        [
          "accept(s|ed)? (either )?(the )?(lsat,? )?(or )?(the )?gre",
          "gre (in lieu of|instead of|as an alternative)",
          "(lsat|gre) or (the )?(gre|lsat)",
          "gre (scores )?(are|is) (also )?accepted",
          "submit (a )?gre",
        ].join("|"),
      ).test(t)
    ) {
      f.greAccepted.push({ value: true, evidence: ev, confidence: 0.8 });
    }
  }
  if (/jd-?next/.test(t) && /accept|in lieu|instead|alternative|submit/.test(t)) {
    const neg = /(do(es)? not|will not|no longer) accept/.test(t);
    f.jdNextAccepted.push({ value: !neg, evidence: ev, confidence: 0.75 });
  }
  if (
    /\blsat\b/.test(t) &&
    /(required|must (take|submit)|accept)/.test(t) &&
    !/not required/.test(t) &&
    // Undergraduate ACT/SAT pathways (e.g. 3+3 programs) are not the J.D. test policy.
    // (case-sensitive acronyms, so "sat for the LSAT" still counts).
    !/\bACT\b|\bSAT\b/.test(s)
  ) {
    f.lsatRequiredOrAccepted.push({ value: true, evidence: ev, confidence: 0.7 });
  }
}

/** The maximum number of letters a sentence allows ("up to three letters"), if stated. */
function maxLetters(s: string): number | null {
  const max =
    /(?:up to|no more than|maximum of|a maximum of)\s+(one|two|three|four|five|six|[1-6])\s+(?:letters?|recommendations?)/i.exec(
      s,
    );
  return max ? (NUMBER_WORDS[max[1]!.toLowerCase()] ?? null) : null;
}

/** A bare count before "letters of recommendation" ("two letters of recommendation"). */
function statedLetterCount(s: string): number | null {
  const m =
    /\b(one|two|three|four|[1-4])\s+(?:\(\d\)\s*)?(?:letters? of recommendation|recommendation letters?|letters? of reference)/i.exec(
      s,
    );
  return m ? (NUMBER_WORDS[m[1]!.toLowerCase()] ?? null) : null;
}

const COUNT = "(one|two|three|four|[1-4])";
const LETTERS_NOUN = "(?:letters? of recommendation|recommendation letters?|letters? of reference)";

/**
 * "at least two (2) letters of recommendation": the count, if stated, in group 1. Each optional
 * part between the verb and the noun carries its own trailing space, so no two runs of spaces
 * can share the same characters (the earlier `\s*\(?(n)?\)?\s*` backtracked over long gaps).
 */
export const REQUIRED_LETTERS = new RegExp(
  String.raw`(?:at least|minimum of|a minimum of|require[sd]?|submit|two|three|one)\s*` +
    String.raw`(?:\(?${COUNT}\)?\s*|\(\)?\s*|\)\s*)?(?:\(\d\)\s*)?${LETTERS_NOUN}`,
  "i",
);

/**
 * "no more than two double-spaced pages": the page count in group 1, or a range in groups 1
 * and 2. Only the groups are read, and an optional lead-in ("no more than") never changes
 * them, so the pattern starts at the count instead of retrying every space before it.
 */
export const STATEMENT_PAGES = new RegExp(
  String.raw`${COUNT}\s*(?:(?:-|–|to)\s*${COUNT}\s*)?(?:\(\d\)\s*)?(?:double-spaced\s+|typed\s+)?pages?`,
  "i",
);

function scanRecommendations(f: AdmissionsFindings, s: string, t: string, ev: string) {
  // Letters of recommendation.
  const lettersOptional = new RegExp(
    [
      String.raw`(recommend(ed)?|encourage[ds]?|welcome[ds]?)[^.]{0,30}\b(but|though)\b[^.]{0,20}\bnot require`,
      "(are|is) (optional|not required)",
      "not required",
      "optional (letters?|recommendations?)",
    ].join("|"),
  ).test(t);
  const range = new RegExp(
    String.raw`\b(one|two|three|four|[1-4])\s*(?:to|-|–|or)\s*(` +
      ["two", "three", "four", "five", "six", "[2-6]"].join("|") +
      String.raw`)\s+(?:\(\d\)\s*)?(?:letters?|recommendations?)`,
    "i",
  ).exec(s);
  if (
    /letters? of recommendation|recommendation letters?|letters? of reference/.test(t) &&
    lettersOptional
  ) {
    f.recommendations.push({
      value: { required: 0, max: maxLetters(s) },
      evidence: ev,
      confidence: 0.7,
    });
  } else if (
    range &&
    /letters? of recommendation|recommendation letters?|letters? of reference|letters?/.test(t)
  ) {
    // "two to four letters": the lower bound is required, the upper bound is the maximum.
    f.recommendations.push({
      value: {
        required: NUMBER_WORDS[range[1]!.toLowerCase()] ?? null,
        max: NUMBER_WORDS[range[2]!.toLowerCase()] ?? null,
      },
      evidence: ev,
      confidence: 0.75,
    });
  } else if (/letters? of recommendation|recommendation letters?|letters? of reference/.test(t)) {
    const req = REQUIRED_LETTERS.exec(s);
    const reqN = req?.[1] ? (NUMBER_WORDS[req[1].toLowerCase()] ?? null) : statedLetterCount(s);
    const maxN = maxLetters(s);
    if (reqN !== null || maxN !== null) {
      f.recommendations.push({
        value: { required: reqN, max: maxN },
        evidence: ev,
        confidence: 0.7,
      });
    }
  }
}

function scanPersonalStatement(f: AdmissionsFindings, s: string, t: string, ev: string) {
  // Personal statement length.
  if (/personal statement/.test(t)) {
    const m = STATEMENT_PAGES.exec(s);
    if (m) {
      const hi = m[2] ?? m[1]!;
      const n = NUMBER_WORDS[hi.toLowerCase()];
      if (n) f.personalStatementPages.push({ value: n, evidence: ev, confidence: 0.7 });
    }
  }
}

function scanRequirements(f: AdmissionsFindings, t: string, ev: string) {
  // Explicit lookarounds: "\b" does not treat accented letters (é) as word characters.
  if (
    /(?<![a-z])(r[eé]sum[eé]|curriculum vitae|cv)(?![a-z])/.test(t) &&
    /(required|must|submit|include|should)/.test(t) &&
    !/optional/.test(t)
  ) {
    f.resumeRequired.push({ value: true, evidence: ev, confidence: 0.65 });
  }
  if (
    /credential assembly service|\bcas\b report|\blsac cas\b|through (the )?cas\b/.test(t) &&
    /(require|must|through|register|subscri)/.test(t)
  ) {
    f.casRequired.push({ value: true, evidence: ev, confidence: 0.75 });
  }
}

function scanProcess(f: AdmissionsFindings, t: string, ev: string) {
  if (/early decision/.test(t)) {
    const binding = bindingOf(t);
    f.earlyDecision.push({ value: { binding }, evidence: ev, confidence: 0.7 });
  }
  if (
    /\binterviews?\b/.test(t) &&
    /(admission|applicant|invit|by invitation|offer|conduct)/.test(t)
  ) {
    f.interviews.push({ value: ev, evidence: ev, confidence: 0.6 });
  }
  // Scholarship offers and transfer decisions on a rolling basis say nothing about J.D.
  // admissions.
  if (/rolling (admissions?|basis)/.test(t) && !/scholarship|transfer|financial aid/.test(t))
    f.rolling.push({ value: true, evidence: ev, confidence: 0.75 });
  if (
    /(optional|diversity|why [a-z]+|supplemental) (essay|statement)|statement of (diversity|perspective)|addend(um|a)/.test(
      t,
    )
  ) {
    f.optionalEssays.push({ value: ev, evidence: ev, confidence: 0.6 });
  }
}

export function extractAdmissions(text: string): AdmissionsFindings {
  const f: AdmissionsFindings = {
    applicationFee: [],
    feeWaiver: [],
    deadlines: [],
    greAccepted: [],
    jdNextAccepted: [],
    lsatRequiredOrAccepted: [],
    recommendations: [],
    personalStatementPages: [],
    resumeRequired: [],
    casRequired: [],
    earlyDecision: [],
    interviews: [],
    rolling: [],
    optionalEssays: [],
  };
  for (const s of sentences(text)) {
    // FAQ headings ("Should I take the LSAT or GRE?") pose questions; they state no policy.
    if (s.trim().endsWith("?")) continue;
    const t = s.toLowerCase();
    const ev = snippet(s);

    scanFee(f, s, t, ev);
    scanDeadlines(f, s, ev);
    scanTests(f, s, t, ev);
    scanRecommendations(f, s, t, ev);
    scanPersonalStatement(f, s, t, ev);
    scanRequirements(f, t, ev);
    scanProcess(f, t, ev);
  }
  return {
    ...f,
    applicationFee: unique(f.applicationFee),
    deadlines: unique(f.deadlines),
    recommendations: unique(f.recommendations),
    personalStatementPages: unique(f.personalStatementPages),
    greAccepted: unique(f.greAccepted),
    jdNextAccepted: unique(f.jdNextAccepted),
    earlyDecision: unique(f.earlyDecision),
  };
}

/**
 * Parse the free-text "Application deadline" field of an ABA 509 report into dates.
 * Only fully specified dates (with a year) are returned as `complete`; month/day-only
 * mentions are returned separately so they can go to review instead of being given a year.
 */
export function parseAba509DeadlineText(text: string | null | undefined): {
  complete: { month: number; day: number; year: number }[];
  partial: { month: number; day: number }[];
  rolling: boolean;
} {
  const out = {
    complete: [] as { month: number; day: number; year: number }[],
    partial: [] as { month: number; day: number }[],
    rolling: false,
  };
  if (!text) return out;
  if (/rolling/i.test(text)) out.rolling = true;
  for (const d of findDates(text)) {
    if (d.year) out.complete.push({ month: d.month, day: d.day, year: d.year });
    else out.partial.push({ month: d.month, day: d.day });
  }
  return out;
}

export function isoDate(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
