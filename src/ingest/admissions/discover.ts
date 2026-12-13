/**
 * Discover a law school's official admissions pages from its website (the URL printed on
 * its ABA 509 report). Only links on the same registrable domain are followed, so
 * third-party sites are never treated as official sources.
 */

import { findAnchors, replaceTags } from "@/lib/linear-text";

export function registrableDomain(host: string): string {
  const parts = host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".");
  if (parts.length <= 2) return parts.join(".");
  const tail2 = parts.slice(-2).join(".");
  // e.g. law.ua.edu → ua.edu ; foo.co.uk style domains are not expected here
  return tail2;
}

export function sameSite(a: string, b: string): boolean {
  try {
    return registrableDomain(new URL(a).hostname) === registrableDomain(new URL(b).hostname);
  } catch {
    return false;
  }
}

const POSITIVE: [RegExp, number][] = [
  [/j\.?d\.?[-\s_]*admission/i, 6],
  [/admissions?/i, 4],
  [/apply|application/i, 3],
  [/deadline/i, 3],
  [/requirement|instructions|how[-\s]to[-\s]apply/i, 3],
  [/prospective|future[-\s]students/i, 1],
];
const NEGATIVE = new RegExp(
  "(" +
    [
      "llm",
      String.raw`ll\.m`,
      String.raw`lll?\.?m`,
      "graduate",
      "master",
      String.raw`m\.?s\.?l`,
      "msl",
      "jsd",
      String.raw`s\.?j\.?d`,
      "certificate",
      "online",
      "undergrad",
      "transfer",
      "visiting",
      "mls",
      String.raw`m\.?l\.?s`,
      "news",
      "event",
      "calendar",
      "alumni",
      "giving",
      "donat",
      "faculty",
      "library",
      "career",
      "clinic",
      "staff",
      "login",
      "mailto:",
      "tel:",
      String.raw`\.pdf$`,
    ].join("|") +
    ")",
  "i",
);

export type LinkCandidate = { url: string; text: string; score: number };

/** A link's href resolved to an absolute same-site http(s) URL without a fragment, or null. */
function resolveSameSiteLink(hrefRaw: string, baseUrl: string): URL | null {
  if (!hrefRaw || hrefRaw.startsWith("#") || /^(javascript|mailto|tel):/i.test(hrefRaw))
    return null;
  let url: URL;
  try {
    url = new URL(hrefRaw, baseUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.hash = "";
  return sameSite(url.toString(), baseUrl) ? url : null;
}

/** Score of a link's path and text, or null when it points at a non-J.D. page. */
function admissionsScore(hay: string): number | null {
  if (NEGATIVE.test(hay) && !/j\.?d\.?[-\s_]*admission/i.test(hay)) return null;
  let score = 0;
  for (const [p, w] of POSITIVE) if (p.test(hay)) score += w;
  return score;
}

/** Extract and score links that look like J.D. admissions pages. */
export function scoreLinks(html: string, baseUrl: string): LinkCandidate[] {
  const out = new Map<string, LinkCandidate>();
  for (const a of findAnchors(html)) {
    const hrefRaw = a.href.trim();
    const text = replaceTags(a.inner, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    const url = resolveSameSiteLink(hrefRaw, baseUrl);
    if (!url) continue;
    const key = url.toString();
    const score = admissionsScore(`${url.pathname} ${text}`);
    if (score === null || score < 3) continue;
    const prev = out.get(key);
    if (!prev || prev.score < score) out.set(key, { url: key, text, score });
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}
