/*
 * Pure normalization and duplicate detection for opportunity candidates and listings.
 * The dedupe key is: normalized organization | normalized title | application-URL host+path.
 */

/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function normalizeText(v: string | null | undefined): string {
  if (!v) return "";
  return v
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const ORG_NOISE = new Set(["the", "inc", "llc", "llp", "pc", "co", "corp", "ltd"]);

/** Organization names compare without "The", "Inc." and similar noise words. */
export function normalizeOrganization(v: string | null | undefined): string {
  return normalizeText(v)
    .split(" ")
    .filter((w) => w && !ORG_NOISE.has(w))
    .join(" ");
}

/**
 * A parsed http(s) URL, or null. Rejects other schemes, missing hosts, embedded credentials and
 * hosts without a dot (except localhost is also rejected: listings point at public pages).
 */
export function parseHttpUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v || v.length > 2000 || /\s/.test(v)) return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!u.hostname?.includes(".")) return null;
  if (u.username || u.password) return null;
  return u;
}

export function isValidHttpUrl(raw: string | null | undefined): boolean {
  return parseHttpUrl(raw) !== null;
}

/** `s` without any run of `ch` at its end (a linear-time equivalent of `/ch+$/`). */
function stripTrailing(s: string, ch: string): string {
  let end = s.length;
  while (end > 0 && s[end - 1] === ch) end--;
  return s.slice(0, end);
}

/** Query parameters that only track a visit and never identify a page. */
const TRACKING_PARAMS = new RegExp(
  "^(" +
    [
      "utm(_[a-z_]+)?",
      "gclid",
      "fbclid",
      "msclkid",
      "mc_[a-z]+",
      "_ga",
      "_gl",
      "ref",
      "referrer",
      "source",
      "src",
      "trk",
      "trackingid",
    ].join("|") +
    String.raw`)$`,
  "i",
);

/**
 * Canonical comparison key for a URL: host without www. (scheme ignored), path without a
 * trailing slash or index page, lowercased, plus the query parameters that identify a page
 * (tracking parameters dropped, the rest sorted). Fragments are ignored.
 */
export function urlKey(raw: string | null | undefined): string {
  const u = parseHttpUrl(raw);
  if (!u) return "";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  let path: string;
  try {
    path = decodeURIComponent(u.pathname).toLowerCase();
  } catch {
    path = u.pathname.toLowerCase();
  }
  path = stripTrailing(path.replace(/\/(index|default)\.(html?|aspx?|php)$/, "/"), "/");
  const params = [...u.searchParams.entries()]
    .filter(([k, v]) => v !== "" && !TRACKING_PARAMS.test(k))
    .map(([k, v]) => `${k.toLowerCase()}=${v}`)
    .sort((a, b) => a.localeCompare(b));
  return params.length ? `${host}${path}?${params.join("&")}` : `${host}${path}`;
}

/**
 * Dedupe key: organization | title | URL key, plus | cycle when the listing names one, so the
 * same program in two cycles ("Summer 2027", "Summer 2028") is two listings, and the same
 * organization, title and cycle is one.
 */
export function dedupeKey(input: {
  organization: string | null | undefined;
  title: string | null | undefined;
  url: string | null | undefined;
  cycle?: string | null;
}): string {
  const parts = [
    normalizeOrganization(input.organization),
    normalizeText(input.title),
    urlKey(input.url),
  ];
  const cycle = normalizeText(input.cycle);
  if (cycle) parts.push(cycle);
  return parts.join("|").slice(0, 600);
}

/** Organization, title and cycle only (no URL): the same program posted under two URLs. */
export function programKey(input: {
  organization: string | null | undefined;
  title: string | null | undefined;
  cycle?: string | null;
}): string {
  return [
    normalizeOrganization(input.organization),
    normalizeText(input.title),
    normalizeText(input.cycle),
  ].join("|");
}

function tokens(v: string): Set<string> {
  return new Set(
    normalizeText(v)
      .split(" ")
      .filter((w) => w.length > 2 && !["and", "the", "for", "program", "internship"].includes(w)),
  );
}

/** Jaccard similarity of title words (0..1). */
export function titleSimilarity(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return normalizeText(a) === normalizeText(b) && x.size === 0 ? 1 : 0;
  let both = 0;
  for (const t of x) if (y.has(t)) both++;
  return both / (x.size + y.size - both);
}

export type DuplicateReason = "same_key" | "same_url" | "similar_title";
export type DuplicateMatch<T> = { item: T; reason: DuplicateReason };

/**
 * Possible duplicates of a proposed record among existing ones, strongest reason first.
 * "same_url" compares the proposal's URL with the existing application and source URLs.
 */
export function findDuplicates<
  T extends {
    dedupeKey: string | null;
    organization: string | null;
    title: string | null;
    urls: (string | null | undefined)[];
  },
>(
  proposal: { organization: string | null; title: string | null; url: string | null },
  existing: T[],
): DuplicateMatch<T>[] {
  const key = dedupeKey(proposal);
  const pUrl = urlKey(proposal.url);
  const pOrg = normalizeOrganization(proposal.organization);
  const out: DuplicateMatch<T>[] = [];
  for (const item of existing) {
    if (item.dedupeKey && item.dedupeKey === key) {
      out.push({ item, reason: "same_key" });
      continue;
    }
    if (pUrl && item.urls.some((u) => urlKey(u) === pUrl)) {
      out.push({ item, reason: "same_url" });
      continue;
    }
    if (
      pOrg &&
      proposal.title &&
      item.title &&
      normalizeOrganization(item.organization) === pOrg &&
      titleSimilarity(proposal.title, item.title) >= 0.6
    )
      out.push({ item, reason: "similar_title" });
  }
  const rank: Record<DuplicateReason, number> = { same_key: 0, same_url: 1, similar_title: 2 };
  return out.sort((a, b) => rank[a.reason] - rank[b.reason]);
}

/** URL-safe slug from organization and title (a suffix is added by the caller if taken). */
export function slugify(organization: string, title: string): string {
  const s = normalizeText(`${organization} ${title}`).replaceAll(" ", "-").slice(0, 90);
  return stripTrailing(s, "-") || "opportunity";
}

/** Host of a URL without www., for display and access policy checks. */
export function hostOf(raw: string | null | undefined): string {
  const u = parseHttpUrl(raw);
  return u ? u.hostname.toLowerCase().replace(/^www\./, "") : "";
}

/** LSAC pages are never fetched automatically (project rule). */
export function isNeverAutoFetchHost(raw: string | null | undefined): boolean {
  const h = hostOf(raw);
  return h === "lsac.org" || h.endsWith(".lsac.org");
}
