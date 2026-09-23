import { REGIONS, resolveState, STATES, type Region } from "@/lib/geo";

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
  classMin?: number;
  classMax?: number;
  barPassMin?: number;
  employmentPctMin?: number;
  program?: string;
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

  // Program / opportunity terms searched in verified program data.
  take(
    /\b(public interest|environmental|immigration|intellectual property|tax|criminal|health|international|business|technology|patent|human rights|family|juvenile|veterans?)\s+(clinics?|programs?|certificates?|concentrations?)\b/,
    (m) => {
      filters.program = `${m[1]} ${m[2]}`;
      chips.push({ key: "program", label: `Programs matching “${m[1]} ${m[2]}”` });
    },
  );
  take(
    /\b(clinics?|joint degrees?|j\.?d\.?\/mba|jd\/mba|certificates?|journals?|moot court|study abroad|externships?)\b/,
    (m) => {
      filters.program = m[1];
      chips.push({ key: "program", label: `Programs matching “${m[1]}”` });
    },
  );

  const residual = text
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ")
    .trim();
  if (residual) filters.q = residual;
  return { filters, chips, residual };
}

export const REGION_OPTIONS = REGIONS;
