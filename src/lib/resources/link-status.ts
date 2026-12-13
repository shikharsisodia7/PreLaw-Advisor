/**
 * How a Resource Library link check is read. Pure functions, so the rules are unit tested.
 *
 * Only a definite answer from the site counts as broken (404 or 410, or a page that says it was
 * not found). A refusal (401, 403, 429, a robots.txt disallow or a bot challenge) is "blocked":
 * a blocked fetch is not evidence that the page is gone, and a blocked page is never recorded
 * as machine-verified. A redirect to a different page is "moved" and goes to an administrator;
 * the stored link is never rewritten or removed automatically.
 */

import { replaceTags, trimTrailing } from "@/lib/linear-text";

export const LINK_STATUSES = [
  "not_checked",
  "ok",
  "moved",
  "broken",
  "blocked",
  "unreachable",
] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];

export const LINK_STATUS_LABELS: Record<LinkStatus, string> = {
  not_checked: "Not checked",
  ok: "Opens",
  moved: "Moved (redirects elsewhere)",
  broken: "Broken",
  blocked: "Blocked automated check",
  unreachable: "Could not connect",
};

/** Statuses an administrator should look at. `blocked` is listed but is not a fault. */
export const LINK_STATUSES_NEEDING_REVIEW: readonly LinkStatus[] = ["moved", "broken"];

export type CheckInput =
  | {
      ok: true;
      status: number;
      url: string;
      finalUrl: string;
      title?: string | null;
      heading?: string | null;
      /** The page is a bot-challenge interstitial served with a 2xx status. */
      challenge?: boolean;
    }
  | { ok: false; status: number | null; code: string };

/**
 * Two URLs name the same page when they differ only in scheme, a leading `www.`, letter case of
 * the host, a trailing slash or a fragment. Query strings count.
 */
export function samePage(a: string, b: string): boolean {
  const norm = (s: string) => {
    try {
      const u = new URL(s);
      const host = u.hostname.toLowerCase().replace(/^www\./, "");
      const path = trimTrailing(u.pathname, "/").toLowerCase() || "/";
      return `${host}${path}${u.search}`;
    } catch {
      return s;
    }
  };
  return norm(a) === norm(b);
}

const NOT_FOUND_TEXT =
  /\b(page not found|404 not found|not found \| |page cannot be found|error 404)\b/i;

/** Whether a 200 response is actually a "not found" page (soft 404). */
export function looksNotFound(title?: string | null, heading?: string | null): boolean {
  const t = `${title ?? ""} | ${heading ?? ""}`;
  return NOT_FOUND_TEXT.test(t) || /^\s*404\b/.test(title ?? "") || /^\s*404\b/.test(heading ?? "");
}

export function classifyResourceCheck(r: CheckInput): LinkStatus {
  if (!r.ok) {
    if (r.status === 404 || r.status === 410) return "broken";
    if (
      r.code === "robots_disallowed" ||
      r.status === 401 ||
      r.status === 403 ||
      r.status === 429 ||
      r.status === 503
    )
      return "blocked";
    // A page that answered with a body we declined to read (a PDF, a large file) still exists.
    if (r.code === "content_type" || r.code === "too_large") return "ok";
    return "unreachable";
  }
  if (r.challenge) return "blocked";
  if (looksNotFound(r.title, r.heading)) return "broken";
  return samePage(r.url, r.finalUrl) ? "ok" : "moved";
}

/** Bot-challenge interstitials served with a 2xx status (we never try to get past them). */
export function isChallengePage(title: string | null | undefined, body: string): boolean {
  const t = (title ?? "").toLowerCase();
  if (t.includes("just a moment") || t.includes("attention required") || t === "access denied")
    return true;
  return /cf-chl|challenge-platform|captcha-delivery|px-captcha|_Incapsula_Resource/i.test(
    body.slice(0, 20_000),
  );
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  ndash: "–",
  mdash: "—",
  reg: "®",
  trade: "™",
};

function decodeText(s: string): string {
  return replaceTags(s, " ", true)
    .replaceAll(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replaceAll(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replaceAll(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .replaceAll(/\s+/g, " ")
    .trim();
}

function metaContent(html: string, attr: "name" | "property", key: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const k = new RegExp(String.raw`\b${attr}\s*=\s*["']${key}["']`, "i");
    if (!k.test(tag)) continue;
    const c = /\bcontent\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
    if (c) return decodeText(c[2] ?? c[3] ?? "") || null;
  }
  return null;
}

/** Title, first heading and meta description of an HTML page, as plain text (bounded). */
export function pageSummary(html: string): {
  title: string | null;
  heading: string | null;
  description: string | null;
} {
  const cut = (s: string | null | undefined, max: number) => (s ? s.slice(0, max) : null);
  const head = html.slice(0, 400_000);
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(head)?.[1];
  return {
    title: cut(decodeText(title ?? "") || metaContent(head, "property", "og:title"), 300),
    heading: cut(decodeText(h1 ?? "") || null, 300),
    description: cut(
      metaContent(head, "name", "description") ?? metaContent(head, "property", "og:description"),
      400,
    ),
  };
}
