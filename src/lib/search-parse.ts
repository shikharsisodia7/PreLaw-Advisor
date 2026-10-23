import { REGIONS, resolveState, STATES, type Region } from "@/lib/geo";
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

/**
 * Translate a natural-language query into explicit directory filters. Only recognised
 * patterns become filters; everything else stays in `residual` for plain text search.
 * The chips returned are shown to the user so the translation is always inspectable.
 */
export function parseSearchQuery(input: string): ParsedQuery {
  let text = ` ${input.toLowerCase().replace(/[“”"]/g, " ").replace(/\s+/g, " ").trim()} `;
  const filters: DirectoryFilters = {};
  const chips: ParsedQuery["chips"] = [];
  const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
    const m = re.exec(text);
    if (m) {
      fn(m);
      text = text.replace(m[0], " ");
    }
  };
  const cmp = String.raw`(under|below|less than|at most|<=?|over|above|more than|at least|>=?)`;
  const isMax = (w: string) => /under|below|less|most|</.test(w);

  take(
    new RegExp(String.raw`\b(?:median\s+)?lsat(?:\s+median)?\s+(?:is\s+)?${cmp}\s+(1[2-8]\d)\b`),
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
    new RegExp(
      String.raw`\b(?:median\s+)?(?:u?gpa)(?:\s+median)?\s+(?:is\s+)?${cmp}\s+([0-4]\.\d{1,2})\b`,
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
  take(new RegExp(String.raw`\btuition\s+(?:is\s+)?${cmp}\s+\$?([\d,]+k?)\b`), (m) => {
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
    new RegExp(
      String.raw`\b(?:first[- ]time\s+)?bar(?:\s+passage|\s+pass(?:\s+rate)?)?\s+(?:rate\s+)?${cmp}\s+(\d{1,3})\s*%?`,
    ),
    (m) => {
      filters.barPassMin = Number(m[2]);
      chips.push({ key: "barPassMin", label: `First-time bar passage ≥ ${filters.barPassMin}%` });
    },
  );
  take(/\b(?:accept(?:s|ing)?\s+(?:the\s+)?gre|gre\s+accepted|gre)\b/, () => {
    filters.greReported = true;
    chips.push({ key: "greReported", label: "Enrolled GRE-admitted students (latest 509)" });
  });
  take(/\bpart[- ]?time\b|\bevening\b/, () => {
    filters.partTime = true;
    chips.push({ key: "partTime", label: "ABA-approved part-time program" });
  });
  take(/\bfull[- ]?time\b/, () => {
    filters.fullTime = true;
    chips.push({ key: "fullTime", label: "Full-time program" });
  });
  take(/\b(online|distance|hybrid)\b/, () => {
    filters.distance = true;
    chips.push({ key: "distance", label: "Distance-education J.D." });
  });
  take(/\bearly decision\b/, () => {
    filters.earlyDecision = true;
    chips.push({ key: "earlyDecision", label: "Early Decision (verified, current cycle)" });
  });
  take(/\bpublic\b(?!\s+interest)/, () => {
    filters.type = "public";
    chips.push({ key: "type", label: "Public institution" });
  });
  take(/\bprivate\b/, () => {
    filters.type = "private";
    chips.push({ key: "type", label: "Private institution" });
  });
  take(/\bprovisional(?:ly approved)?\b/, () => {
    filters.status = "aba_provisional";
    chips.push({ key: "status", label: "Provisionally approved" });
  });

  // Regions (multi-word first).
  for (const w of Object.keys(REGION_WORDS).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(String.raw`\b${w}\b`);
    if (re.test(text) && !filters.region) {
      filters.region = REGION_WORDS[w];
      chips.push({ key: "region", label: `${filters.region} region` });
      text = text.replace(re, " ");
    }
  }
  // States: full names (longest first) then USPS codes written in capitals in the original.
  const names = Object.entries(STATES)
    .map(([code, v]) => [code, v.name.toLowerCase()] as const)
    .sort((a, b) => b[1].length - a[1].length);
  const states: string[] = [];
  for (const [code, name] of names) {
    const re = new RegExp(String.raw`\b${name}\b`);
    if (
      re.test(text) &&
      !(code === "WA" && /\bwashington\s+(university|and lee|dc|d\.c)/.test(text))
    ) {
      states.push(code);
      text = text.replace(re, " ");
    }
  }
  for (const m of input.matchAll(/\b([A-Z]{2})\b/g)) {
    const code = resolveState(m[1]!);
    if (code && !states.includes(code) && code !== "IN" && code !== "OR" && code !== "ME") {
      states.push(code);
      text = text.replace(new RegExp(String.raw`\b${m[1]!.toLowerCase()}\b`), " ");
    }
  }
  if (states.length) {
    filters.states = states;
    chips.push({ key: "states", label: states.map((s) => STATES[s]!.name).join(", ") });
  }

  // Joint degrees: "JD MBA", "jd/mph", "J.D.-M.P.P.".
  const pairing = findDegreePairings(
    input.replace(/\bj\.?\s?d\.?\s+(?=[a-z])/gi, "JD/").toUpperCase(),
  )[0];
  if (pairing && pairing.partner !== "B.A." && pairing.partner !== "B.S.") {
    filters.pairing = pairing.pairing;
    chips.push({ key: "pairing", label: `Joint degree: ${pairing.pairing}` });
    text = text.replace(/\bj\.?\s?d\.?\s?[/\-–\s]\s?[a-z.]{2,8}\b/, " ");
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
  for (const [re, kind] of KIND_WORDS) {
    if (filters.programKind || (kind === "joint_degree" && filters.pairing)) break;
    if (!re.test(text)) continue;
    filters.programKind = kind;
    chips.push({
      key: "programKind",
      label: `Verified ${(programType(kind)?.pluralName ?? kind).toLowerCase()}`,
    });
    text = text.replace(re, " ");
  }

  // Areas of law: the longest catalog name or alias found in what is left of the query.
  const area = findAreaInText(text);
  if (area) {
    filters.area = area.slug;
    chips.push({ key: "area", label: `Area of law: ${area.name}` });
    text = text.replace(area.matched, " ");
  }

  const residual = text
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ")
    .trim();
  if (residual) filters.q = residual;
  return { filters, chips, residual };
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
      const phrase = words.slice(i, i + len).join(" ");
      // Single common words ("law", "health") are too loose on their own unless they are an
      // area's own name with "law" attached.
      const candidates = len === 1 ? [`${phrase} law`] : [phrase, `${phrase} law`];
      if (len === 1 && (phrase.length < 4 || STOP.has(phrase))) continue;
      for (const c of candidates) {
        const slug = resolveArea(c);
        if (!slug) continue;
        const name = PRACTICE_AREAS.find((a) => a.slug === slug)!.name;
        const withLaw = words[i + len] === "law" ? `${phrase} law` : phrase;
        return { slug, name, matched: withLaw };
      }
    }
  }
  return null;
}

export const REGION_OPTIONS = REGIONS;
