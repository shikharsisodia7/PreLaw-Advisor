import {
  delimitedSpans,
  findAnchors,
  replaceSpans,
  replaceTags,
  stripTrailingParenGroup,
  yearGroup,
} from "@/lib/linear-text";
import { normalizeSchoolName } from "../normalize";

const ENTITY_TEXT: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&#39;": "'",
  "&rsquo;": "'",
  "&#8217;": "'",
  "&quot;": '"',
};
/** Decode in one pass so "&amp;quot;" stays "&quot;" (no double unescaping). */
const decodeEntity = (m: string): string => ENTITY_TEXT[m] ?? m;

export const PARSER_VERSION_COUNCIL_LIST = "aba-council-list-v1";

export const COUNCIL_LIST_BASE =
  "https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools";

export const COUNCIL_PAGES = {
  alphabetical: `${COUNCIL_LIST_BASE}/alphabetical/`,
  partTime: `${COUNCIL_LIST_BASE}/part-time/`,
  distanceJd: `${COUNCIL_LIST_BASE}/distance-education/distance-education-jd-programs/`,
} as const;

export type CouncilStatus = "aba_approved" | "aba_provisional" | "aba_probation" | "aba_teach_out";

export type CouncilEntry = {
  listName: string;
  approvalYear: number | null;
  status: CouncilStatus;
  markers: string[];
  note: string | null;
};

/**
 * The official website the Council list links each school to, keyed by the list name as
 * printed ("High Point"). This is the only ABA-published website for a school that has not
 * yet filed a 509 report.
 */
export function parseCouncilLinks(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of findAnchors(html, true)) {
    const text = replaceTags(a.inner, " ")
      .replace(/&(?:nbsp|amp|#39|rsquo|#8217);/g, decodeEntity)
      .replace(/\s+/g, " ")
      .trim();
    // List entries are printed as "Name (1937)", optionally with status markers.
    const group = yearGroup(text);
    if (!group) continue;
    const name = text.slice(0, group[0]).replace(/[+*]/g, "").trim();
    let url: URL;
    try {
      url = new URL(a.href.trim());
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    if (/(^|\.)americanbar\.org$/i.test(url.hostname)) continue;
    url.protocol = "https:";
    if (name && !out.has(name)) out.set(name, url.toString());
  }
  return out;
}

/** Reduce an HTML page to its visible text lines. */
export function htmlToLines(html: string): string[] {
  const withoutScripts = html
    .replace(/<script\b[\s\S]*?<\/script(?:\s[^>]*)?>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style(?:\s[^>]*)?>/gi, " ")
    .replace(/<(br|\/p|\/li|\/div|\/h\d|\/tr)\b[^>]*>/gi, "\n");
  return replaceTags(withoutScripts, " ")
    .replace(/&(?:nbsp|amp|#39|rsquo|#8217|quot);/g, decodeEntity)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function councilStatus(stars: number, plus: boolean): CouncilStatus {
  if (stars >= 2) return "aba_teach_out";
  if (stars === 1) return "aba_probation";
  return plus ? "aba_provisional" : "aba_approved";
}

/** One line of the alphabetical list, or null when the line is not a school entry. */
function parseAlphabeticalLine(raw: string): CouncilEntry | null {
  const line = raw.trim();
  if (/^[A-Z]$/.test(line)) return null; // letter headings
  const group = yearGroup(line);
  if (!group) return null;
  const years = [...line.slice(group[0] + 1, group[1]).matchAll(/\d{4}/g)].map((m) => Number(m[0]));
  const nameEnd = Math.min(
    ...[line.indexOf("("), line.indexOf("+"), line.indexOf("*")].filter((i) => i >= 0),
  );
  const listName = line.slice(0, nameEnd).trim();
  const groups = delimitedSpans(line, "(", ")", 0);
  const markerText = replaceSpans(line, groups, "");
  const stars = (markerText.match(/\*/g) ?? []).length;
  const plus = markerText.includes("+");
  const status = councilStatus(stars, plus);
  const extra = groups
    .map(([open, close]) => line.slice(open + 1, close - 1))
    .filter((g) => !/^\d{4}$/.test(g.trim()));
  return {
    listName,
    approvalYear: years.length ? years.at(-1)! : null,
    status,
    markers: [...(plus ? ["+"] : []), ...(stars ? ["*".repeat(stars)] : [])],
    note: extra.length ? extra.join("; ") : null,
  };
}

/**
 * Parse the ABA "Council-Approved Law Schools in Alphabetical Order" page.
 * Markers published on the page: "+" provisionally approved, "*" probation,
 * "**" on a teach-out plan.
 */
export function parseAlphabeticalList(lines: string[]): CouncilEntry[] {
  const start = lines.findIndex((l) => /in Alphabetical Order/i.test(l));
  const end = lines.findIndex((l, i) => i > start && /^\+\s*Provisionally approved/i.test(l));
  if (start < 0 || end < 0)
    throw new Error("Alphabetical list markers not found — page layout changed?");
  const out: CouncilEntry[] = [];
  for (const raw of lines.slice(start + 1, end)) {
    const entry = parseAlphabeticalLine(raw);
    if (entry) out.push(entry);
  }
  return out;
}

/**
 * Parse a simple list page (e.g. part-time programs). The heading text also appears in the
 * site navigation, so the list starts at the LAST occurrence of the heading.
 */
export function parseSimpleList(
  lines: string[],
  startPattern: RegExp,
  endPattern: RegExp,
): string[] {
  let start = -1;
  lines.forEach((l, i) => {
    if (startPattern.test(l)) start = i;
  });
  if (start < 0) throw new Error(`List start ${startPattern} not found — page layout changed?`);
  const rel = lines.slice(start + 1).findIndex((l) => endPattern.test(l));
  const body = lines.slice(start + 1, rel < 0 ? undefined : start + 1 + rel);
  return body.filter((l) => !/^[A-Z]$/.test(l) && l.length > 2);
}

/** Part-time program list page. */
export function parsePartTimeList(lines: string[]): string[] {
  const out = parseSimpleList(
    lines,
    /With Approved Part-Time Programs/i,
    /^Legal Education and Admissions to the Bar Section$/i,
  );
  if (out.length < 20) throw new Error(`Part-time list suspiciously short (${out.length})`);
  return out;
}

/** Distance-education J.D. programs page (the acquiescence list, before the footnotes). */
export function parseDistanceJdList(
  lines: string[],
): { name: string; fullyOnline: boolean; hasFullAndPartTime: boolean }[] {
  let start = -1;
  lines.forEach((l, i) => {
    if (/with Acquiescence for Distance Education J\.?D\.? Programs/i.test(l)) start = i;
  });
  const end = lines.findIndex((l, i) => i > start && /^\*\s*Law schools with both/i.test(l));
  if (start < 0 || end < 0) throw new Error("Distance-education list markers not found");
  const out = lines
    .slice(start + 1, end)
    .filter(
      (l) =>
        /(law|school|college|university)/i.test(l) && !/^(The|A law school|Additionally)\b/.test(l),
    )
    .map((l) => ({
      name: stripTrailingParenGroup(l.replace(/[*+]/g, "")).trim(),
      fullyOnline: l.includes("+"),
      hasFullAndPartTime: l.includes("*"),
    }));
  if (out.length < 3) throw new Error(`Distance-education list suspiciously short (${out.length})`);
  return out;
}

// ── Name matching ───────────────────────────────────────────────────────────

const STATE_WORDS: Record<string, string> = {
  "little rock": "arkansas little rock",
};

/** Abbreviations used on ABA lists, expanded token-wise before comparison. */
const ABBREVIATIONS: Record<string, string[]> = {
  unt: ["north", "texas"],
  p: [],
  r: [],
  pr: ["puerto", "rico"],
};

/** Tokens that identify an institution (location/proper nouns), ignoring filler words. */
export function nameTokens(name: string): string[] {
  let s = name;
  // "Akron, University of" / "AKRON, THE UNIVERSITY OF" → "University of Akron"
  const comma = /^([^,]+),\s*(the\s+)?(university|college)(\s+of)?(.*)$/i.exec(s);
  if (comma) s = `${comma[3]} of ${comma[1]} ${comma[5] ?? ""}`;
  s = s.replace(/\s[-–|]\s/g, " ");
  const norm = normalizeSchoolName(s.replace(/\bP\.\s?R\.?(?=\s|$)/gi, "PR"));
  const expanded = STATE_WORDS[norm] ?? norm;
  return expanded
    .split(" ")
    .flatMap((t) => ABBREVIATIONS[t] ?? [t])
    .filter((t) => t && !["and", "for", "a", "de", "du", "iit", "jr", "inc"].includes(t));
}

function compact(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export type MatchCandidate<T> = { key: T; names: string[]; approvalYear?: number | null };

/**
 * Similarity between a list name and one candidate name: the better of (share of the list
 * name's tokens found in the candidate) and (share of the candidate's tokens found in the
 * list name), minus a small penalty for unmatched extra tokens.
 */
export function nameScore(a: string, b: string): number {
  const at = nameTokens(a);
  const bt = nameTokens(b);
  if (!at.length || !bt.length) return 0;
  const bs = new Set(bt);
  const as = new Set(at);
  const hitsA = at.filter((t) => bs.has(t)).length;
  const hitsB = bt.filter((t) => as.has(t)).length;
  const extra = at.filter((t) => !bs.has(t)).length + bt.filter((t) => !as.has(t)).length;
  return Math.max(hitsA / at.length, hitsB / bt.length) - Math.min(extra, 8) * 0.01;
}

function yearAdjustment(diff: number | null): number {
  if (diff === null) return 0;
  if (diff === 0) return 0.1;
  return diff <= 3 ? 0.05 : 0;
}

function candidateScore<T>(
  listName: string,
  c: MatchCandidate<T>,
  approvalYear?: number | null,
): number {
  // An exact full-name match (e.g. "New York Law School") outranks a token-only tie
  // ("New York University").
  const base = Math.max(
    ...c.names.map((n) => nameScore(listName, n) + (compact(n) === compact(listName) ? 0.2 : 0)),
  );
  // The "approved since" year printed on 509 reports is school-entered and often differs
  // from the Council list by a year or more, so it is only a tie-breaker, never a veto.
  const diff = approvalYear && c.approvalYear ? Math.abs(approvalYear - c.approvalYear) : null;
  return base + yearAdjustment(diff);
}

/** Best unambiguous single match (used for secondary lists). */
export function matchByTokens<T>(
  listName: string,
  candidates: MatchCandidate<T>[],
  opts: { approvalYear?: number | null; minScore?: number } = {},
): { key: T; score: number } | null {
  const scored = candidates
    .map((c) => ({ key: c.key, score: candidateScore(listName, c, opts.approvalYear) }))
    .sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  if (!first || first.score < (opts.minScore ?? 0.8)) return null;
  if (second && Math.abs(first.score - second.score) < 0.001) return null; // ambiguous
  return first;
}

/**
 * Globally assign list entries to candidates: all (entry, candidate) pairs above the
 * threshold are ranked by score and assigned greedily, each side used at most once. This
 * prevents an early generic entry ("Washington University") from claiming the record a
 * later, more specific entry ("George Washington") matches better.
 */
export function assignEntries<T>(
  entries: { name: string; approvalYear?: number | null }[],
  candidates: MatchCandidate<T>[],
  minScore = 0.8,
): Map<number, T> {
  const pairs: { e: number; key: T; score: number }[] = [];
  entries.forEach((entry, e) => {
    for (const c of candidates) {
      const score = candidateScore(entry.name, c, entry.approvalYear);
      if (score >= minScore) pairs.push({ e, key: c.key, score });
    }
  });
  pairs.sort((a, b) => b.score - a.score);
  const byEntry = new Map<number, T>();
  const usedKeys = new Set<T>();
  for (const p of pairs) {
    if (byEntry.has(p.e) || usedKeys.has(p.key)) continue;
    // Skip if this entry has another unassigned candidate with an identical score (ambiguous).
    const tie = pairs.some(
      (q) =>
        q.e === p.e &&
        q.key !== p.key &&
        !usedKeys.has(q.key) &&
        Math.abs(q.score - p.score) < 0.001,
    );
    if (tie) continue;
    byEntry.set(p.e, p.key);
    usedKeys.add(p.key);
  }
  return byEntry;
}
