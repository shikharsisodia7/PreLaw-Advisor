import { resolveState, STATES, type Region } from "@/lib/geo";
import { PRACTICE_AREAS, resolveArea } from "@/lib/taxonomy/practice-areas";
import { findDegreePairings, programType } from "@/lib/taxonomy/program-types";

/**
 * Directory filters. Every filter maps to a real column; nothing is inferred.
 */
export type DirectoryFilters = {
  q?: string;
  states?: string[];
  region?: Region;
  status?: "aba_approved" | "aba_provisional" | "aba_probation" | "aba_teach_out";
  type?: "public" | "private";
  partTime?: boolean;
  fullTime?: boolean;
  distance?: boolean;
  greReported?: boolean;
  earlyDecision?: boolean;
  /** Admission test the school's verified current-cycle policy accepts. */
  acceptsTest?: "gre" | "jd_next";
  /** Verified rolling admission with no fixed deadline, current cycle. */
  rolling?: boolean;
  /** ABA-reported application fee, at most this many dollars (0 = no fee). */
  feeMax?: number;
  lsatMin?: number;
  lsatMax?: number;
  gpaMin?: number;
  gpaMax?: number;
  tuitionMax?: number;
  tuitionMin?: number;
  grantsPctMin?: number;
  /** Acceptance rate in percent (0–100), as the directory stores it. */
  acceptanceMin?: number;
  acceptanceMax?: number;
  classMin?: number;
  classMax?: number;
  barPassMin?: number;
  employmentPctMin?: number;
  program?: string;
  /** Slug of an area of law; matches schools with verified evidence in it or a subarea. */
  area?: string;
  /** A program_types key, e.g. "clinic"; matches schools with a verified program of that type. */
  programKind?: string;
  /** A normalized joint-degree pairing, e.g. "J.D./M.B.A.". */
  pairing?: string;
};

export type ParsedQuery = {
  filters: DirectoryFilters;
  chips: { key: keyof DirectoryFilters; label: string }[];
  residual: string;
};

const REGION_WORDS: Record<string, Region> = {
  northeast: "Northeast",
  northeastern: "Northeast",
  "new england": "Northeast",
  midwest: "Midwest",
  midwestern: "Midwest",
  south: "South",
  southern: "South",
  southeast: "South",
  west: "West",
  western: "West",
  "west coast": "West",
};

const STOP = new Set([
  "law",
  "schools",
  "school",
  "that",
  "with",
  "a",
  "an",
  "the",
  "in",
  "of",
  "for",
  "and",
  "programs",
  "program",
  "which",
  "show",
  "me",
  "find",
  "list",
  "all",
]);

function num(s: string): number {
  const t = s.replace(/[$,]/g, "").toLowerCase();
  if (t.endsWith("k")) return Number(t.slice(0, -1)) * 1000;
  return Number(t);
}

/** Working state while a query is translated: what is left of the text, and what was found. */
type ParseState = {
  text: string;
  filters: DirectoryFilters;
  chips: ParsedQuery["chips"];
};

const CMP = "(under|below|less than|at most|<=?|over|above|more than|at least|>=?)";
const isMax = (w: string) => /under|below|less|most|</.test(w);

/** Run `re` against the remaining text; on a match, apply `fn` and remove the matched words. */
function take(st: ParseState, re: RegExp, fn: (m: RegExpExecArray) => void): void {
  const m = re.exec(st.text);
  if (m) {
    fn(m);
    st.text = st.text.replace(m[0], " ");
  }
}

function takeScoreFilters(st: ParseState): void {
  const { filters, chips } = st;
  take(
    st,
    new RegExp(String.raw`\b(?:median\s+)?lsat(?:\s+median)?\s+(?:is\s+)?${CMP}\s+(1[2-8]\d)\b`),
    (m) => {
      const v = Number(m[2]);
      const exclusive = /under|below|less than|^<$/.test(m[1]!);
      if (isMax(m[1]!)) {
        filters.lsatMax = exclusive ? v - 1 : v;
        chips.push({ key: "lsatMax", label: `Median LSAT ≤ ${filters.lsatMax}` });
      } else {
        filters.lsatMin = /over|above|more than|^>$/.test(m[1]!) ? v + 1 : v;
        chips.push({ key: "lsatMin", label: `Median LSAT ≥ ${filters.lsatMin}` });
      }
    },
  );
  take(
    st,
    new RegExp(
      String.raw`\b(?:median\s+)?(?:u?gpa)(?:\s+median)?\s+(?:is\s+)?${CMP}\s+([0-4]\.\d{1,2})\b`,
    ),
    (m) => {
      const v = Number(m[2]);
      if (isMax(m[1]!)) {
        filters.gpaMax = v;
        chips.push({ key: "gpaMax", label: `Median GPA ≤ ${v.toFixed(2)}` });
      } else {
        filters.gpaMin = v;
        chips.push({ key: "gpaMin", label: `Median GPA ≥ ${v.toFixed(2)}` });
      }
    },
  );
}

function takeCostAndOutcomeFilters(st: ParseState): void {
  const { filters, chips } = st;
  take(st, new RegExp(String.raw`\btuition\s+(?:is\s+)?${CMP}\s+\$?([\d,]+k?)\b`), (m) => {
    const v = num(m[2]!);
    if (isMax(m[1]!)) {
      filters.tuitionMax = v;
      chips.push({ key: "tuitionMax", label: `Resident tuition ≤ $${v.toLocaleString("en-US")}` });
    } else {
      filters.tuitionMin = v;
      chips.push({ key: "tuitionMin", label: `Resident tuition ≥ $${v.toLocaleString("en-US")}` });
    }
  });
  take(
    st,
    new RegExp(
      String.raw`\b(?:first[- ]time\s+)?bar(?:\s+passage|\s+pass(?:\s+rate)?)?\s+(?:rate\s+)?${CMP}\s+(\d{1,3})\s*%?`,
    ),
    (m) => {
      filters.barPassMin = Number(m[2]);
      chips.push({ key: "barPassMin", label: `First-time bar passage ≥ ${filters.barPassMin}%` });
    },
  );
}

function takeFlagFilters(st: ParseState): void {
  const { filters, chips } = st;
  // "Accepts the GRE" is a question about the school's admission policy, which only its own
  // verified test policy answers; enrolled GRE admits (509) is a different filter.
  take(
    st,
    new RegExp(
      String.raw`\b(?:` +
        [
          String.raw`accept(?:s|ing)?\s+(?:the\s+)?jd[- ]?next`,
          String.raw`jd[- ]?next(?:\s+accepted)?`,
        ].join("|") +
        String.raw`)\b`,
    ),
    () => {
      filters.acceptsTest = "jd_next";
      chips.push({ key: "acceptsTest", label: "Accepts JD-Next (verified, current cycle)" });
    },
  );
  take(st, /\b(?:accept(?:s|ing)?\s+(?:the\s+)?gre|gre\s+accepted|gre)\b/, () => {
    filters.acceptsTest = "gre";
    chips.push({ key: "acceptsTest", label: "Accepts the GRE (verified, current cycle)" });
  });
  take(st, /\brolling(?:\s+admissions?)?\b/, () => {
    filters.rolling = true;
    chips.push({ key: "rolling", label: "Rolling admission (verified, current cycle)" });
  });
  take(st, /\b(?:no|free|without(?:\s+an?)?)\s+application\s+fees?\b/, () => {
    filters.feeMax = 0;
    chips.push({ key: "feeMax", label: "No application fee (ABA-reported)" });
  });
  take(
    st,
    /\bapplication\s+fees?\s+(?:is\s+)?(?:under|below|less than|at most|<=?)\s+\$?(\d{1,4})\b/,
    (m) => {
      filters.feeMax = Number(m[1]);
      chips.push({ key: "feeMax", label: `Application fee ≤ $${filters.feeMax} (ABA-reported)` });
    },
  );
  take(st, /\bpart[- ]?time\b|\bevening\b/, () => {
    filters.partTime = true;
    chips.push({ key: "partTime", label: "ABA-approved part-time program" });
  });
  take(st, /\bfull[- ]?time\b/, () => {
    filters.fullTime = true;
    chips.push({ key: "fullTime", label: "Full-time program" });
  });
  take(st, /\b(online|distance|hybrid)\b/, () => {
    filters.distance = true;
    chips.push({ key: "distance", label: "Distance-education J.D." });
  });
  take(st, /\bearly decision\b/, () => {
    filters.earlyDecision = true;
    chips.push({ key: "earlyDecision", label: "Early Decision (verified, current cycle)" });
  });
  take(st, /\bpublic\b(?!\s+interest)/, () => {
    filters.type = "public";
    chips.push({ key: "type", label: "Public institution" });
  });
  take(st, /\bprivate\b/, () => {
    filters.type = "private";
    chips.push({ key: "type", label: "Private institution" });
  });
  take(st, /\bprovisional(?:ly approved)?\b/, () => {
    filters.status = "aba_provisional";
    chips.push({ key: "status", label: "Provisionally approved" });
  });
}

function takeRegion(st: ParseState): void {
  // Regions (multi-word first).
  for (const w of Object.keys(REGION_WORDS).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(String.raw`\b${w}\b`);
    if (re.test(st.text) && !st.filters.region) {
      st.filters.region = REGION_WORDS[w];
      st.chips.push({ key: "region", label: `${st.filters.region} region` });
      st.text = st.text.replace(re, " ");
    }
  }
}

function takeStates(st: ParseState, input: string): void {
  // States: full names (longest first) then USPS codes written in capitals in the original.
  const names = Object.entries(STATES)
    .map(([code, v]) => [code, v.name.toLowerCase()] as const)
    .sort((a, b) => b[1].length - a[1].length);
  const states: string[] = [];
  for (const [code, name] of names) {
    const re = new RegExp(String.raw`\b${name}\b`);
    if (
      re.test(st.text) &&
      !(code === "WA" && /\bwashington\s+(university|and lee|dc|d\.c)/.test(st.text))
    ) {
      states.push(code);
      st.text = st.text.replace(re, " ");
    }
  }
  for (const m of input.matchAll(/\b([A-Z]{2})\b/g)) {
    const code = resolveState(m[1]!);
    if (code && !states.includes(code) && code !== "IN" && code !== "OR" && code !== "ME") {
      states.push(code);
      st.text = st.text.replace(new RegExp(String.raw`\b${m[1]!.toLowerCase()}\b`), " ");
    }
  }
  if (states.length) {
    st.filters.states = states;
    st.chips.push({ key: "states", label: states.map((s) => STATES[s]!.name).join(", ") });
  }
}

function takePairing(st: ParseState, input: string): void {
  // Joint degrees: "JD MBA", "jd/mph", "J.D.-M.P.P.".
  const pairing = findDegreePairings(
    input.replace(/\bj\.?\s?d\.?\s+(?=[a-z])/gi, "JD/").toUpperCase(),
  )[0];
  if (pairing && pairing.partner !== "B.A." && pairing.partner !== "B.S.") {
    st.filters.pairing = pairing.pairing;
    st.chips.push({ key: "pairing", label: `Joint degree: ${pairing.pairing}` });
    st.text = st.text.replace(/\bj\.?\s?d\.?\s?[/\-–\s]\s?[a-z.]{2,8}\b/, " ");
  }
}

// Program types: "clinic", "certificates", "joint degree".
const KIND_WORDS: [RegExp, string][] = [
  [/\bclinics?\b/, "clinic"],
  [/\bcertificates?\b/, "certificate"],
  [/\b(concentrations?|specializations?)\b/, "concentration"],
  [/\b(joint|dual) degrees?\b/, "joint_degree"],
  [/\b(centers?|institutes?)\b/, "center_institute"],
  [/\bexternships?\b/, "externship"],
  [/\bjournals?\b/, "journal"],
  [/\bmoot court\b/, "moot_court"],
  [/\bstudy abroad\b/, "study_abroad"],
  [/\bll\.?m\.?\b/, "llm"],
];

function takeProgramKind(st: ParseState): void {
  for (const [re, kind] of KIND_WORDS) {
    if (st.filters.programKind || (kind === "joint_degree" && st.filters.pairing)) break;
    if (!re.test(st.text)) continue;
    st.filters.programKind = kind;
    st.chips.push({
      key: "programKind",
      label: `Verified ${(programType(kind)?.pluralName ?? kind).toLowerCase()}`,
    });
    st.text = st.text.replace(re, " ");
  }
}

function takeArea(st: ParseState): void {
  // Areas of law: the longest catalog name or alias found in what is left of the query.
  const area = findAreaInText(st.text);
  if (area) {
    st.filters.area = area.slug;
    st.chips.push({ key: "area", label: `Area of law: ${area.name}` });
    st.text = st.text.replace(area.matched, " ");
  }
}

/**
 * Translate a natural-language query into explicit directory filters. Only recognised
 * patterns become filters; everything else stays in `residual` for plain text search.
 * The chips returned are shown to the user so the translation is always inspectable.
 */
export function parseSearchQuery(input: string): ParsedQuery {
  const st: ParseState = {
    text: ` ${input.toLowerCase().replace(/[“”"]/g, " ").replace(/\s+/g, " ").trim()} `,
    filters: {},
    chips: [],
  };
  takeScoreFilters(st);
  takeCostAndOutcomeFilters(st);
  takeFlagFilters(st);
  takeRegion(st);
  takeStates(st, input);
  takePairing(st, input);
  takeProgramKind(st);
  takeArea(st);

  const residual = st.text
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ")
    .trim();
  if (residual) st.filters.q = residual;
  return { filters: st.filters, chips: st.chips, residual };
}

/**
 * Find an area of law named in free text. Word sequences are tried longest first and must
 * resolve through the catalog's names and aliases, so nothing is guessed.
 */
export function findAreaInText(
  text: string,
): { slug: string; name: string; matched: string } | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  for (let len = Math.min(5, words.length); len >= 1; len--) {
    for (let i = 0; i + len <= words.length; i++) {
      const found = areaAt(words, i, len);
      if (found) return found;
    }
  }
  return null;
}

/** Try the `len` words starting at `i` as an area name or alias. */
function areaAt(
  words: string[],
  i: number,
  len: number,
): { slug: string; name: string; matched: string } | null {
  const phrase = words.slice(i, i + len).join(" ");
  // Single common words ("law", "health") are too loose on their own unless they are an
  // area's own name with "law" attached.
  const candidates = len === 1 ? [`${phrase} law`] : [phrase, `${phrase} law`];
  if (len === 1 && (phrase.length < 4 || STOP.has(phrase))) return null;
  for (const c of candidates) {
    const slug = resolveArea(c);
    if (!slug) continue;
    const name = PRACTICE_AREAS.find((a) => a.slug === slug)!.name;
    const withLaw = words[i + len] === "law" ? `${phrase} law` : phrase;
    return { slug, name, matched: withLaw };
  }
  return null;
}

export { REGIONS as REGION_OPTIONS } from "@/lib/geo";
