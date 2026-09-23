/**
 * Discover a law school's official admissions pages from its website (the URL printed on
 * its ABA 509 report). Only links on the same registrable domain are followed, so
 * third-party sites are never treated as official sources.
 */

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
const NEGATIVE =
  /(llm|ll\.m|lll?\.?m|graduate|master|m\.?s\.?l|msl|jsd|s\.?j\.?d|certificate|online|undergrad|transfer|visiting|mls|m\.?l\.?s|news|event|calendar|alumni|giving|donat|faculty|library|career|clinic|staff|login|mailto:|tel:|\.pdf$)/i;

export type LinkCandidate = { url: string; text: string; score: number };

/** Extract and score links that look like J.D. admissions pages. */
export function scoreLinks(html: string, baseUrl: string): LinkCandidate[] {
  const out = new Map<string, LinkCandidate>();
  const re = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const hrefRaw = m[2]!.trim();
    const text = m[3]!
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    if (!hrefRaw || hrefRaw.startsWith("#") || /^(javascript|mailto|tel):/i.test(hrefRaw)) continue;
    let url: URL;
    try {
      url = new URL(hrefRaw, baseUrl);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    url.hash = "";
    const key = url.toString();
    if (!sameSite(key, baseUrl)) continue;
    const hay = `${url.pathname} ${text}`;
    if (NEGATIVE.test(hay) && !/j\.?d\.?[-\s_]*admission/i.test(hay)) continue;
    let score = 0;
    for (const [p, w] of POSITIVE) if (p.test(hay)) score += w;
    if (score < 3) continue;
    const prev = out.get(key);
    if (!prev || prev.score < score) out.set(key, { url: key, text, score });
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}
