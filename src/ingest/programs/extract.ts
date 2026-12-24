/**
 * Deterministic extraction of structured programs from a law school's own web pages.
 *
 * A program is recognised by its own name ("Immigration Law Clinic", "J.D./M.B.A.",
 * "Certificate in Health Law"), read from a heading, list item, link or table cell. Every
 * finding keeps the verbatim text it came from and the page it was on.
 *
 * Findings are CANDIDATES. Nothing extracted here is published without review, and nothing is
 * inferred: a school that mentions environmental law in a news story has not thereby been
 * found to offer an environmental law program.
 */
import * as dom from "@/ingest/html";
import {
  asciiLower,
  isLineTerminator,
  isSpace,
  skipSpace,
  spaceRunStart,
  stripTrailingParenGroup,
  trimWhere,
} from "@/lib/linear-text";
import { resolveArea } from "@/lib/taxonomy/practice-areas";
import { findDegreePairings } from "@/lib/taxonomy/program-types";

export const PARSER_VERSION_PROGRAMS = "programs-generic-v3";

export type ProgramFinding = {
  kind: string;
  /** The program's name in canonical form (see `canonicalName`). */
  name: string;
  degreePairing: string | null;
  partnerDegree: string | null;
  /** Link target when the name was a link, else null. */
  url: string | null;
  /** The text exactly as printed on the page. */
  evidence: string;
  confidence: number;
};

export type PageContext = {
  url: string;
  title: string;
  h1: string;
  /** What the page as a whole is about, judged from its URL, title and main heading. */
  topic: PageTopic | null;
};

export type PageTopic =
  | "clinics"
  | "joint_degrees"
  | "certificates"
  | "concentrations"
  | "centers"
  | "journals"
  | "advocacy"
  | "externships"
  | "degrees"
  | "study_abroad";

const TOPIC_PATTERNS: [PageTopic, RegExp][] = [
  ["joint_degrees", /\b(joint|dual|concurrent|combined)[-\s]+degrees?\b/i],
  ["clinics", /\bclinic(s|al)?\b/i],
  ["certificates", /\bcertificates?\b/i],
  [
    "concentrations",
    /\b(concentrations?|specializations?|areas? of (study|focus|concentration|emphasis)|pathways?|focus areas?|tracks)\b/i,
  ],
  ["centers", /\b(centers?|institutes?)\b/i],
  ["journals", /\b(journals?|law reviews?|publications)\b/i],
  ["advocacy", /\b(moot court|trial advocacy|advocacy programs?|mock trial)\b/i],
  ["externships", /\b(externships?|field placements?)\b/i],
  ["study_abroad", /\b(study abroad|international programs?|exchange programs?)\b/i],
  ["degrees", /\b(degree programs?|degrees|ll\.?m\.?|graduate programs?)\b/i],
];

export function classifyPage(url: string, title: string, h1: string): PageTopic | null {
  let path = "";
  try {
    path = decodeURIComponent(new URL(url).pathname).replace(/[-_/]+/g, " ");
  } catch {
    path = "";
  }
  // The main heading says most about a page; the URL path and <title> are weaker signals.
  for (const hay of [h1, path, title]) {
    for (const [topic, re] of TOPIC_PATTERNS) if (re.test(hay)) return topic;
  }
  return null;
}

// ── Staying on the law school's own site ────────────────────────────────────

function host(h: string): string {
  return h.toLowerCase().replace(/^www\./, "");
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end--;
  return value.slice(0, end);
}

/**
 * Whether `url` belongs to the law school whose site is `base`. A law school is often a
 * section of its university's site ("umt.edu/law/"), so sharing a domain is not enough: the
 * university's aquatics center is not a program of the law school.
 *
 *  - base with a path ("umt.edu/law/")  → same host and under that path
 *  - base on its own host ("law.duke.edu") → same host
 */
export function withinSchoolSite(url: string, base: string): boolean {
  try {
    const u = new URL(url);
    const b = new URL(base);
    if (host(u.hostname) !== host(b.hostname)) return false;
    const page = stripTrailingSlashes(b.pathname).replace(/\/(index|home|default)\.\w+$/i, "");
    // A site recorded as a page ("/university/law.html") owns the section of the same name.
    const basePath = page.replace(/\.(html?|php|aspx?|cfm|jsp)$/i, "");
    if (!basePath) return true;
    const p = stripTrailingSlashes(u.pathname);
    return p === page || p === basePath || p.startsWith(`${basePath}/`);
  } catch {
    return false;
  }
}

// ── Names ───────────────────────────────────────────────────────────────────

const GENERIC = new RegExp(
  String.raw`^(our |the |all |view |see |explore |about |list of |more |learn |meet |visit |find |browse |current |featured |other |additional |law |legal |jd |j\.d\. |student |academic )*(` +
    [
      "clinics?",
      "clinical programs?",
      "clinical education",
      "clinic programs?",
      "centers?",
      "institutes?",
      "centers? (and|&) (institutes?|programs?|clinics?)",
      "institutes? (and|&) centers?",
      "journals?",
      "law journals?",
      "law reviews?",
      "journals? (and|&) (law reviews?|publications)",
      "certificates?",
      "certificate programs?",
      "concentrations?",
      "specializations?",
      "joint degrees?",
      "dual degrees?",
      "joint (and|&) dual degrees?",
      "joint degree programs?",
      "dual degree programs?",
      "externships?",
      "externship programs?",
      "field placements?",
      "moot court",
      "study abroad",
      "degrees?",
      "degree programs?",
      "programs?",
      "academics?",
    ].join("|") +
    ")( programs?| overview| home| directory| list| offerings?)?$",
  "i",
);

/** Words that mark navigation, news, logistics and people rather than a program's name. */
const NOISE = new RegExp(
  [
    String.raw`\b(apply|application|deadline|faq|frequently asked|contact|staff|faculty|director|coordinator|professor|news|event|calendar|alumni|alumna|alumnus|giving|donate|donor|newsletter|annual report|handbook|requirement|eligib\w*|how to|register|registration|schedule|tuition|scholarship|fellowship|award|prize|testimonial|podcast|video|photo|gallery|blog|story|stories|symposium|conference|lecture|webinar|cle|job opening|career service|hiring|login|log in|sign in|subscribe|submission|masthead|archive|volume|issue|editorial board|write-on|write on|membership|tryout|bylaw|roster|room|hours|directions|map|parking|intake|seeking help|need help|get help|legal help|request|refer|appointment|internship|initiative|impact|project|legacy|detail|option|travel|highlight|procedure|leadership|homepage|payment|funding|banquet|bootcamp|placement approval|key question|approval process)s?\b`,
    String.raw`\b\d{4}\b`,
    String.raw`[’']\d{2}\b`,
    String.raw`\$\d`,
  ].join("|"),
  "i",
);

/** A headline reports that something happened; a program name does not contain a verb. */
const HEADLINE = new RegExp(
  String.raw`\b(` +
    [
      "launch",
      "explor",
      "submit",
      "expand",
      "earn",
      "creat",
      "grant",
      "celebrat",
      "announc",
      "welcom",
      "host",
      "receiv",
      "win",
      "join",
      "lead",
      "fight",
      "build",
      "open",
      "offer",
      "provid",
      "allow",
      "help",
      "name",
    ].join("|") +
    String.raw`)(s|es|ed|ing)\b|\b(is|are|was|were|will|has|have|shall|to lead|to fight|to study)\b`,
  "i",
);

/** Words that turn a program's name into a page about it ("Clinic Faculty", "LL.M. Students"). */
const ABOUT_WORDS = new RegExp(
  String.raw`\b(` +
    [
      "fellows?",
      "students?",
      "candidates?",
      "graduates?",
      "editors?",
      "administrators?",
      "members?",
      "board",
      "judges?",
      "volunteers?",
      "courses?",
      "coursework",
      "curriculum",
      "enrollment",
      "opportunities",
      "offerings",
      "overview",
      "seminar",
      "practicum",
      "admissions?",
      "brochure",
      "viewbook",
      "orientation",
      "competitions?",
      "tournaments?",
      "teams?",
      "club",
      "society",
      "association",
      "experience",
      "resources",
      "information",
      "covers",
      "winners?",
      "division",
      "president",
      "credits?",
      "fieldwork",
      "independent study",
      "elective",
      "required",
    ].join("|") +
    String.raw`)\b`,
  "i",
);

/** Places that are called a center but are not an academic program of the law school. */
const NOT_ACADEMIC_CENTER = new RegExp(
  String.raw`\b(` +
    [
      "hospital",
      "medical center",
      "health center",
      "performing arts",
      "arena",
      "stadium",
      "convention",
      "conference center",
      "career",
      "professional development",
      "continuing legal education",
      "writing center",
      "student center",
      "campus center",
      "university center",
      "fitness",
      "recreation",
      "aquatics?",
      "counseling",
      "wellness",
      "visitor",
      "welcome",
      "help center",
      "testing",
      "data center",
      "learning center",
      "child care",
      "day care",
      "technology center",
      "copy center",
      "service center",
      "community center",
      "civic center",
      "media center",
      "reading center",
      "advising",
      "academic success",
      "undergraduate",
      "english language",
      "skills center",
      "times union",
      "research (center|institute)",
    ].join("|") +
    String.raw`)\b`,
  "i",
);

/** "Columbia Law School’s Center for …": a program belonging to another institution. */
const OTHER_INSTITUTION = /\b(university|college|school|ualbany)[’']s\b/i;

const OPENS_IN_NEW = /\(?opens in (a )?new (tab|window)\)?$/i;
const DECORATION_SUFFIXES = [
  "open_in_new",
  "expand_more",
  "expand_less",
  "arrow_forward",
  "chevron_right",
  "learn more",
  "read more",
  "»",
  "→",
];
const isWordChar = (ch: string | undefined) => ch !== undefined && /\w/.test(ch);

/**
 * Icon names and link decorations that leak into link text, removed from the end, as
 * `s.replace(/\s*(\(?opens in (a )?new (tab|window)\)?|open_in_new|expand_more|expand_less|
 * arrow_forward|chevron_right|keyboard_arrow_\w+|\badd\b|\blink\b|learn more|read more|»|→)\s*$/i, "")`
 * did. Each decoration must end where the trailing space starts; the earliest start wins.
 */
export function stripDecoration(s: string): string {
  const end = spaceRunStart(s, s.length);
  const text = s.slice(0, end);
  const lower = asciiLower(text);
  const starts: number[] = [];
  const opens = OPENS_IN_NEW.exec(text);
  if (opens) starts.push(opens.index);
  for (const d of DECORATION_SUFFIXES) if (lower.endsWith(d)) starts.push(end - d.length);
  for (const w of ["add", "link"])
    if (lower.endsWith(w) && !isWordChar(text[end - w.length - 1])) starts.push(end - w.length);
  let wordRun = end;
  while (wordRun > 0 && isWordChar(text[wordRun - 1])) wordRun--;
  const arrow = lower.indexOf("keyboard_arrow_", wordRun);
  if (arrow >= 0 && arrow + 15 < end) starts.push(arrow);
  return starts.length ? s.slice(0, spaceRunStart(s, Math.min(...starts))) : s;
}

const EDGE_PUNCTUATION = "•\xb7-–—:|>\xbb,";

/**
 * Bullets, dashes and space removed from both ends of `s`, as
 * `s.replace(/^[\s•·\-–—:|>»,]+|[\s•·\-–—:|>»,]+$/g, "")` did.
 */
export function trimEdgePunctuation(s: string): string {
  return trimWhere(s, (ch) => isSpace(ch) || EDGE_PUNCTUATION.includes(ch));
}

function clean(s: string): string {
  const spaced = s.replace(/[\xa0​]/g, " ").replace(/\s+/g, " ");
  return trimEdgePunctuation(spaced).trim();
}

/**
 * "Hybrid Clinic: Domestic Violence Prosecution Hybrid Clinic": the text after a 3–40 character
 * label and its colon, as `/^[^:]{3,40}:\s*(.{6,})$/.exec(t)?.[1]` reads it. The space after the
 * colon is skipped only as far as six characters remain, and "." never crosses a line break.
 */
export function textAfterLabel(t: string): string | null {
  const colon = t.indexOf(":");
  if (colon < 3 || colon > 40) return null;
  const from = Math.min(skipSpace(t, colon + 1), t.length - 6);
  if (from < colon + 1) return null;
  for (let i = from; i < t.length; i++) if (isLineTerminator(t[i])) return null;
  return t.slice(from);
}

const TERM_NOTE = /^(fall|spring|summer|winter|year[- ]long|full[- ]year|offered)/i;
const ACRONYM = /^[A-Z][A-Za-z&®.-]{1,9}$/;

/** `/\s*\((fall|spring|…|offered)[^)]*\)\s*$/i`: a final "(Fall 2026)"-style note. */
export function stripTermNote(t: string): string {
  return stripTrailingParenGroup(t, (s, from, to) =>
    TERM_NOTE.test(s.slice(from, Math.min(to, from + 10))),
  );
}

/** `/\s*\(([A-Z][A-Za-z&®.-]{1,9})\)\s*$/`: a final acronym in parentheses ("(CLEO)"). */
export function stripTrailingAcronym(t: string): string {
  return stripTrailingParenGroup(
    t,
    (s, from, to) => to - from <= 10 && ACRONYM.test(s.slice(from, to)),
  );
}

/** `/\s*[–-]\s*advanced$/i`: a trailing "– Advanced". */
export function stripAdvancedSuffix(t: string): string {
  if (!asciiLower(t).endsWith("advanced")) return t;
  const dash = spaceRunStart(t, t.length - 8) - 1;
  return t[dash] === "-" || t[dash] === "–" ? t.slice(0, spaceRunStart(t, dash)) : t;
}

/** `/\s+online$/i`: a trailing " online". */
export function stripOnlineSuffix(name: string): string {
  if (!asciiLower(name).endsWith("online")) return name;
  const start = spaceRunStart(name, name.length - 6);
  return start < name.length - 6 ? name.slice(0, start) : name;
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

/** "DEATH PENALTY CLINIC" → "Death Penalty Clinic". Mixed-case names are left alone. */
function fromCapitals(s: string): string {
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length < 6 || letters !== letters.toUpperCase()) return s;
  const small = new Set(["and", "or", "of", "the", "in", "for", "on", "to", "at", "with"]);
  return s
    .toLowerCase()
    .split(" ")
    .map((w, i) =>
      i > 0 && small.has(w)
        ? w
        : w.replace(/(^|[-/(])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase()),
    )
    .join(" ");
}

/**
 * Reduce a label to the program's own name: drop a leading call to action, icon text, a
 * course number, a term or acronym in parentheses and an "Advanced" prefix, so one program
 * read from several places is one finding.
 */
export function canonicalName(raw: string): string {
  let t = clean(raw);
  for (let i = 0; i < 3; i++) t = clean(stripDecoration(t));
  t = t.replace(
    new RegExp(
      "^(" +
        [
          "learn more about",
          "read more about",
          "more about",
          "find out more about",
          "learn about",
          "about",
          "visit",
          "explore",
          "view",
          "see",
          "discover",
          "go to",
          "connect with",
          "in",
        ].join("|") +
        String.raw`)\s+(the\s+|our\s+)?(?=[A-Z])`,
      "i",
    ),
    "",
  );
  // "Hybrid Clinic: Domestic Violence Prosecution Hybrid Clinic" → the part after the colon.
  const afterLabel = textAfterLabel(t);
  if (afterLabel && /\b(clinic|certificate|center|institute|journal|review)\b/i.test(afterLabel))
    t = afterLabel;
  t = stripAdvancedSuffix(stripTrailingAcronym(stripTermNote(t)))
    .replace(/^advanced\s+/i, "")
    .replace(/^the\s+(?=[A-Z])/, "")
    .replace(/[®™]/g, "")
    .replace(/…$/, "");
  return fromCapitals(clean(t));
}

/** A name is plausible when it is short, title-like and not a sentence or a call to action. */
export function plausibleName(name: string): boolean {
  if (name.length < 6 || name.length > 100) return false;
  const words = wordCount(name);
  if (words < 2 || words > 12) return false;
  if (/^[([“"']/.test(name) || /[;|"“”]/.test(name) || name.endsWith("?")) return false;
  if (/[.!]$/.test(name) && !/\b(?:[A-Za-z]\.){1,4}$/.test(name)) return false;
  if (/[.!?]\s+[A-Z]/.test(name.replace(/\b(?:[A-Za-z]{1,4}\.){1,4}/g, ""))) return false;
  // Two labels run together ("Law ClinicHealth Law Clinic").
  if (/[a-z]{3}[A-Z][a-z]/.test(name.replace(/\b(Mc|Mac|De|La|Le)[A-Z]/g, ""))) return false;
  // Course numbers ("LAW JD 709 …").
  if (/^[A-Z]{2,4}\s+([A-Z]{2}\s+)?\d{3}/.test(name) || /\b\d{3}[A-Z]?\b/.test(name)) return false;
  if (GENERIC.test(name) || NOISE.test(name) || HEADLINE.test(name)) return false;
  if (name.replace(/[^A-Za-z]/g, "").length < 5) return false;
  // Title-like: most significant words capitalised.
  const sig = name.split(/\s+/).filter((w) => w.length > 3 && /^[A-Za-z]/.test(w));
  const capped = sig.filter((w) => /^[A-Z]/.test(w)).length;
  if (sig.length >= 2 && capped / sig.length < 0.6) return false;
  return true;
}

const LLM = /\bLL\.?\s?M\.?(?![A-Za-z])|\bMaster of Laws\b/;
const SJD = new RegExp(
  [
    String.raw`\bS\.?J\.?D\.?(?![A-Za-z])`,
    String.raw`\bJ\.?S\.?D\.?(?![A-Za-z])`,
    String.raw`\bDoctor of (the )?(Juridical|Judicial) Science`,
    String.raw`\bDoctor of the Science of Law`,
  ].join("|"),
);
const MASTERS = new RegExp(
  [
    String.raw`\bMaster of (Legal Studies|Studies in Law|Jurisprudence|Science in Law|Science of Law|Science in Legal Studies|Arts in Legal Studies)\b`,
    String.raw`\bJuris Master\b`,
    String.raw`\bM\.?L\.?S\.?(?![A-Za-z])`,
    String.raw`\bM\.?S\.?L\.?(?![A-Za-z])`,
    String.raw`\bM\.J\.(?![A-Za-z])`,
    String.raw`\bJ\.M\.(?![A-Za-z])`,
  ].join("|"),
);

function degreeKind(name: string): "llm" | "sjd_jsd" | "masters_legal_studies" | null {
  if (LLM.test(name)) return "llm";
  if (SJD.test(name)) return "sjd_jsd";
  return MASTERS.test(name) ? "masters_legal_studies" : null;
}

function mastersBaseName(name: string): string {
  if (/juris master|\bJ\.M\./i.test(name)) return "Juris Master";
  if (/\bM\.?S\.?L\.?\b|studies in law/i.test(name)) return "M.S.L.";
  return /\bM\.J\.|jurisprudence/i.test(name) ? "M.J." : "Master of Legal Studies";
}

/** Degrees are named consistently so that "LLM Degree" and "Master of Laws" are one program. */
function degreeFinding(name: string): { kind: string; name: string } | null {
  const kind = degreeKind(name);
  if (!kind) return null;
  if (wordCount(name) > 9 || /\b(university|college)\b/i.test(name) || /[(),]/.test(name))
    return null;
  if (/\bJ\.?\s?D\.?\b/.test(name) || /\bpre-/i.test(name) || ABOUT_WORDS.test(name)) return null;
  if (/\b(dual|joint)\b/i.test(name)) return null;
  const online = /\bonline\b/i.test(name) ? " (online)" : "";
  const bare = stripOnlineSuffix(name);
  const field = /\bin\s+([A-Z][^()]{3,60})$/.exec(bare);
  const f = field ? clean(field[1]!) : null;
  if (kind === "masters_legal_studies") {
    const base = mastersBaseName(name);
    const inField = f ? ` in ${f}` : "";
    return { kind, name: `${base}${inField}${online}` };
  }
  const label = kind === "llm" ? "LL.M." : "S.J.D. / J.S.D.";
  const prefix = /^(executive|general|international)\b/i.exec(name)?.[1];
  const lead = prefix ? `${prefix[0]!.toUpperCase()}${prefix.slice(1).toLowerCase()} ` : "";
  const inField = f ? ` in ${f}` : " program";
  return { kind, name: `${lead}${label}${inField}${online}` };
}

function classifyName(
  name: string,
  topic: PageTopic | null,
): { kind: string; name: string; confidence: number } | null {
  if (OTHER_INSTITUTION.test(name)) return null;
  if (LLM.test(name) || SJD.test(name) || MASTERS.test(name)) {
    const d = degreeFinding(name);
    return d ? { ...d, confidence: 0.7 } : null;
  }
  if (ABOUT_WORDS.test(name)) return null;
  // undefined means "not a study program word"; null means "rejected", which is final.
  const study = classifyStudyName(name, topic);
  return study === undefined ? classifyActivityName(name, topic) : study;
}

type NameClass = { kind: string; name: string; confidence: number } | null;

/** A classified name, more confident when the page itself is about that kind of program. */
function classified(
  kind: string,
  name: string,
  topic: PageTopic | null,
  ownTopic: PageTopic,
  onTopic: number,
  offTopic: number,
): NonNullable<NameClass> {
  return { kind, name, confidence: topic === ownTopic ? onTopic : offTopic };
}

/** Clinics, externships, certificates, concentrations and journals. */
function classifyStudyName(name: string, topic: PageTopic | null): NameClass | undefined {
  if (/\bclinic\b/i.test(name)) {
    if (
      /^(hybrid|first|new|legal|law|the first) clinic$/i.test(name) ||
      /\bclinic (in|at) the\b/i.test(name)
    )
      return null;
    return classified("clinic", name, topic, "clinics", 0.85, 0.7);
  }
  if (/\b(externship|field placement|semester[- ]in[- ]practice)\b/i.test(name))
    return classified("externship", name, topic, "externships", 0.8, 0.65);
  if (/\bcertificate\b/i.test(name))
    return classified("certificate", name, topic, "certificates", 0.85, 0.7);
  if (/\b(concentration|specialization|area of focus|area of emphasis|pathway)\b/i.test(name))
    return classified("concentration", name, topic, "concentrations", 0.85, 0.65);
  if (/\b(law review|law journal|journal of|journal on|journal|law forum)\b/i.test(name)) {
    if (/,/.test(name) && !/journal of|review of/i.test(name)) return null;
    return classified("journal", name, topic, "journals", 0.85, 0.65);
  }
  return undefined;
}

/** Advocacy programs, centers and institutes, and study abroad. */
function classifyActivityName(name: string, topic: PageTopic | null): NameClass {
  if (/\b(moot court|trial advocacy|mock trial|advocacy (program|society|center))\b/i.test(name)) {
    // The bare activity ("Trial Advocacy", "Moot Court & Mock Trial") is a course or a heading.
    if (
      /^((trial|appellate) advocacy|mock trial|moot court)( (and|&) (mock trial|moot court|trial advocacy))?( i+)?( (and|&) i+)?( law)?$/i.test(
        name,
      )
    )
      return null;
    return classified("moot_court", name, topic, "advocacy", 0.8, 0.65);
  }
  if (/\b(center|centre|institute)\b/i.test(name)) {
    if (NOT_ACADEMIC_CENTER.test(name)) return null;
    // "Ilya Shapiro, Cato Institute": a person's affiliation, not a program.
    if (/,/.test(name.split(/\b(center|centre|institute)\b/i)[0]!)) return null;
    if (/^summer\b/i.test(name)) return null;
    return classified("center_institute", name, topic, "centers", 0.85, 0.7);
  }
  if (
    /\b(study abroad|summer abroad|exchange program|semester abroad)\b/i.test(name) ||
    /^summer (program )?in [A-Z][a-z]+/.test(name)
  )
    return classified("study_abroad", name, topic, "study_abroad", 0.8, 0.6);
  return null;
}

/**
 * On a page that IS a list of concentrations, a bare field name is a concentration, but only
 * when the catalog of areas of law recognises it as a field. A course title, a student
 * organization or a navigation link is not.
 */
function concentrationFromList(name: string): boolean {
  if (wordCount(name) > 7 || name.length > 64) return false;
  return resolveArea(name) !== null;
}

/** A page that lists more fields than any school has concentrations is a course catalog. */
const MAX_LISTED_CONCENTRATIONS = 18;

/** The pairing with its field of study, e.g. "J.D./M.S. in Bioethics". */
function jointDegreeName(text: string, pairing: string): string {
  const stripped = text
    .replace(/\b(J\.?\s?D\.?|Dual|Joint|Degree|Programs?)\b/g, " ")
    .replace(/\s+/g, " ");
  const field =
    /\b(?:in|[-–—])\s+((?:[A-Z][\w.&'’-]*)(?:[\s,]+(?:[A-Z][\w.&'’-]*|and|of|the|&)){0,7})/.exec(
      stripped,
    );
  const f = field ? clean(field[1]!) : null;
  return f && f.length >= 4 && f.length <= 60 && !/^(Medicine|Business Administration)$/i.test(f)
    ? `${pairing} in ${f}`
    : pairing;
}

/** Elements that may only wrap a link, in which case the link is read instead. */
const LINK_WRAPPER_TAGS = new Set(["li", "td", "dt"]);

/** Elements that hold one entry of a list of concentrations. */
function listItemTag(tag: string): boolean {
  return (
    tag === "li" || tag === "a" || /^h[2-4]$/.test(tag) || tag === "summary" || tag === "button"
  );
}

/** One finding per kind and normalized name. */
function findingKey(f: ProgramFinding): string {
  const name = f.name
    .toLowerCase()
    .replaceAll("&", "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${f.kind}|${name}`;
}

/** An href resolved against the page to an absolute http(s) URL without a fragment. */
function resolveHref(href: string | undefined, pageUrl: string): string | null {
  if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) return null;
  try {
    const u = new URL(href, pageUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** A program recognised by its own name. Site chrome caps the confidence. */
function namedFinding(
  text: string,
  rawText: string,
  url: string | null,
  topic: PageTopic | null,
  inChrome: boolean,
): ProgramFinding | null {
  const c = classifyName(text, topic);
  if (!c) return null;
  return {
    kind: c.kind,
    name: c.name,
    degreePairing: null,
    partnerDegree: null,
    url,
    evidence: rawText,
    confidence: inChrome ? Math.min(c.confidence, 0.6) : c.confidence,
  };
}

/** A bare field name in a list item on a page that is itself a list of concentrations. */
function isListedConcentration(
  topic: PageTopic | null,
  inChrome: boolean,
  tag: string,
  text: string,
): boolean {
  return topic === "concentrations" && !inChrome && listItemTag(tag) && concentrationFromList(text);
}

function jointDegreeConfidence(bachelor: boolean, topic: PageTopic | null): number {
  if (bachelor) return 0.65;
  return topic === "joint_degrees" ? 0.85 : 0.7;
}

/** Findings for the degree pairings named in a label, or none when the label is not a program. */
function jointDegreeFindings(
  text: string,
  rawText: string,
  pairings: ReturnType<typeof findDegreePairings>,
  url: string | null,
  topic: PageTopic | null,
): ProgramFinding[] {
  if (wordCount(text) > 10 || HEADLINE.test(text) || NOISE.test(text)) return [];
  if (/\b(practicum|course|seminar|students?)\b/i.test(text)) return [];
  return pairings.map((p) => {
    const bachelor = p.partner === "B.A." || p.partner === "B.S.";
    return {
      kind: bachelor ? "jd_accelerated" : "joint_degree",
      name: pairings.length === 1 && !bachelor ? jointDegreeName(text, p.pairing) : p.pairing,
      degreePairing: p.pairing,
      partnerDegree: p.partner,
      url,
      evidence: rawText,
      confidence: jointDegreeConfidence(bachelor, topic),
    };
  });
}

export function extractPrograms(
  html: string,
  pageUrl: string,
  schoolSite: string = pageUrl,
): {
  page: PageContext;
  findings: ProgramFinding[];
} {
  const doc = dom.parseHtml(html);
  const title = clean(dom.text(dom.first("title", doc)));
  dom.removeAll("script, style, noscript, template, svg, iframe, form", doc);
  // Icon fonts print their glyph names as text.
  dom.removeAll("[class*=material-icons], [class*=material-symbols], [aria-hidden=true]", doc);
  const h1 = clean(dom.text(dom.first("h1", doc)));
  const topic = classifyPage(pageUrl, title, h1);
  const page: PageContext = { url: pageUrl, title, h1, topic };

  // Site-wide chrome repeats on every page and says nothing about this page's subject.
  const chrome = new Set<dom.Element>();
  for (const el of dom.all(
    "nav, header, footer, [role=navigation], [role=banner], [role=contentinfo], aside",
    doc,
  )) {
    chrome.add(el);
    for (const d of dom.all("*", el)) chrome.add(d);
  }

  const out = new Map<string, ProgramFinding>();
  const listed: ProgramFinding[] = [];
  const add = (f: ProgramFinding) => {
    const key = findingKey(f);
    const prev = out.get(key);
    if (!prev || f.confidence > prev.confidence || (!prev.url && f.url)) out.set(key, f);
  };

  const resolve = (href: string | undefined) => resolveHref(href, pageUrl);

  const candidates = dom.all(
    "h1, h2, h3, h4, h5, li, a, dt, td, th, summary, button, strong, figcaption",
    doc,
  );
  for (const el of candidates) {
    const tag = el.name.toLowerCase();
    const links = dom.childrenNamed(el, "a");
    // A list item or cell that only wraps a link is read through the link itself.
    if (
      LINK_WRAPPER_TAGS.has(tag) &&
      links.length === 1 &&
      clean(dom.text(el)) === clean(dom.text(links[0]))
    )
      continue;
    const rawText = clean(dom.text(el));
    if (!rawText || rawText.length > 160) continue;
    const linkHref = tag === "a" ? dom.attr(el, "href") : dom.attr(dom.first("a", el), "href");
    const href = resolve(linkHref);
    // A link that leaves the law school's site points at someone else's program.
    if (tag === "a" && href && !withinSchoolSite(href, schoolSite)) continue;
    const url = href && withinSchoolSite(href, schoolSite) ? href : null;
    const text = canonicalName(rawText);
    if (!text) continue;
    const inChrome = chrome.has(el);

    // Joint degrees are recognised by the pairing itself.
    const pairings = findDegreePairings(text);
    if (pairings.length) {
      for (const f of jointDegreeFindings(text, rawText, pairings, url, topic)) add(f);
      continue;
    }

    if (!plausibleName(text)) continue;
    const named = namedFinding(text, rawText, url, topic, inChrome);
    if (named) {
      add(named);
      continue;
    }
    if (isListedConcentration(topic, inChrome, tag, text)) {
      listed.push({
        kind: "concentration",
        name: text,
        degreePairing: null,
        partnerDegree: null,
        url,
        evidence: `${rawText} — listed on “${h1 || title}”`,
        confidence: 0.6,
      });
    }
  }

  const distinct = new Map(listed.map((f) => [f.name.toLowerCase(), f]));
  if (distinct.size <= MAX_LISTED_CONCENTRATIONS) for (const f of distinct.values()) add(f);

  return { page, findings: [...out.values()] };
}

// ── Discovery ───────────────────────────────────────────────────────────────

const LINK_SCORES: [RegExp, number][] = [
  [/\bclinic(s|al)?\b/i, 6],
  [/\b(joint|dual|concurrent|combined)[-\s]+degrees?\b/i, 6],
  [/\bcertificates?\b/i, 5],
  [/\b(concentrations?|specializations?|areas? of (study|focus)|pathways?)\b/i, 5],
  [/\b(centers?|institutes?)\b/i, 5],
  [/\b(journals?|law reviews?)\b/i, 5],
  [/\b(moot court|trial advocacy|advocacy)\b/i, 4],
  [/\b(externships?|field placements?|experiential)\b/i, 4],
  [/\b(degrees?|degree programs?|ll\.?m|graduate programs?)\b/i, 4],
  [/\b(academics?|programs?|curriculum)\b/i, 3],
  [/\b(study abroad|international programs?)\b/i, 3],
];

const LINK_EXCLUDE = new RegExp(
  [
    String.raw`\b(news|events?|calendar|alumni|giving|donate|faculty[- ]?(directory|profiles?)|directory|people|staff|library|login|careers?[- ]services|admissions?|apply|tuition|financial[- ]aid|blog|stories|press|media|podcast|contact|about|visit|map|privacy|accessibility|search|sitemap|bookstore|registrar|forms?|course[- ]?(catalog|descriptions?|listings?|schedule)|courses)\b`,
    String.raw`\.(pdf|docx?|pptx?|xlsx?|jpg|png|zip)$`,
    "mailto:",
    "tel:",
  ].join("|"),
  "i",
);

export type ProgramLink = { url: string; text: string; score: number };

/** Links on a page that look like they lead to lists of programs, best first. */
export function scoreProgramLinks(
  html: string,
  baseUrl: string,
  schoolSite: string,
): ProgramLink[] {
  const doc = dom.parseHtml(html);
  const out = new Map<string, ProgramLink>();
  for (const el of dom.all("a[href]", doc)) {
    const link = programLink(el, baseUrl, schoolSite);
    if (!link) continue;
    const prev = out.get(link.url);
    if (!prev || prev.score < link.score) out.set(link.url, link);
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}

function programLink(el: dom.Element, baseUrl: string, schoolSite: string): ProgramLink | null {
  const href = dom.attr(el, "href") ?? "";
  if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) return null;
  let u: URL;
  try {
    u = new URL(href, baseUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  u.hash = "";
  u.search = "";
  const url = u.toString();
  if (!withinSchoolSite(url, schoolSite)) return null;
  const text = clean(dom.text(el)).slice(0, 100);
  let path = u.pathname;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    // A malformed escape: score the raw path.
  }
  path = path.replace(/[-_/]+/g, " ");
  if (LINK_EXCLUDE.test(`${u.pathname} ${text}`)) return null;
  let score = 0;
  for (const [re, w] of LINK_SCORES) if (re.test(text) || re.test(path)) score += w;
  if (score < 3) return null;
  // Index pages sit near the top of a site; a deep path is more likely one program's page.
  const depth = u.pathname.split("/").filter(Boolean).length;
  if (depth > 5) score -= 2;
  return { url, text, score };
}
