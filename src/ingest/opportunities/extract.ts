import {
  type AnyNode,
  type Element,
  all,
  attr,
  first,
  parseHtml,
  removeAll,
  text,
} from "@/ingest/html";
import { normalizeText, parseHttpUrl, urlKey } from "@/lib/opportunities/normalize";

/*
 * Lead extraction from an official registry page. Pages are untrusted input: they are parsed
 * as data (scripts, styles, forms and iframes removed), never executed or rendered. A lead is
 * only a link worth a reviewer's look; it carries no eligibility, deadline or pay claims.
 */

export type Lead = { title: string; url: string; context: string };

/** Words that make link text worth a reviewer's look. */
const LEAD_WORDS = new RegExp(
  String.raw`\b(` +
    [
      "intern(ship)?s?",
      "extern(ship)?s?",
      "fellow(ship)?s?",
      "volunteer(s|ing)?",
      "students?",
      "undergraduates?",
      "college",
      "summer (programs?|associates?|assistants?)",
      "clerkships?",
      "prelaw",
      "pre-law",
    ].join("|") +
    String.raw`)\b`,
  "i",
);
/** Stricter words for matching a URL path (paths like /county-clerk/ are too noisy). */
const PATH_WORDS = /\b(intern(ship)?s?|extern(ship)?s?|fellow(ship)?s?|undergraduate)\b/i;
const SKIP_WORDS =
  /\b(privacy|accessibility|contact us|login|log in|sign in|facebook|twitter|linkedin|instagram|youtube|donate|newsletter|subscribe|cookie|sitemap|search|home|skip to)\b/i;

/** Hosts commonly used by organizations for their own application systems. */
const APPLICATION_HOSTS = [
  "usajobs.gov",
  "job-boards.greenhouse.io",
  "boards.greenhouse.io",
  "jobs.lever.co",
  "governmentjobs.com",
  "myworkdayjobs.com",
];

/** Same host (ignoring www.) or a known application system. Other subdomains (often
 * translations such as es.example.org) are not followed. */
function sameSiteOrApplicationHost(link: URL, base: URL): boolean {
  const lh = link.hostname.toLowerCase().replace(/^www\./, "");
  const bh = base.hostname.toLowerCase().replace(/^www\./, "");
  if (lh === bh) return true;
  return APPLICATION_HOSTS.some((h) => lh === h || lh.endsWith(`.${h}`));
}

/** Text of an element with a space between child nodes ("Legal Intern" + "Remote"). */
function spacedText(el: AnyNode | null): string {
  const parts: string[] = [];
  const walk = (node: AnyNode) => {
    if (node.type === "text") {
      if (node.data) parts.push(node.data);
    } else if ("children" in node) for (const c of node.children) walk(c);
  };
  if (el) walk(el);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/** The page's <title> (falling back to its first heading). */
export function pageTitle(html: string): string | null {
  const doc = parseHtml(html);
  const t = (text(first("title", doc)) || text(first("h1", doc))).replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 200) : null;
}

export function extractLeads(html: string, pageUrl: string, max = 25): Lead[] {
  const base = parseHttpUrl(pageUrl);
  if (!base) return [];
  const doc = parseHtml(html);
  removeAll("script, style, noscript, form, iframe, header nav, footer", doc);
  const seen = new Set<string>([urlKey(pageUrl)]);
  const out: Lead[] = [];
  for (const el of all("a[href]", doc)) {
    if (out.length >= max) break;
    const lead = leadFrom(el, base, seen);
    if (lead) out.push(lead);
  }
  return out;
}

function leadFrom(el: Element, base: URL, seen: Set<string>): Lead | null {
  const href = attr(el, "href") ?? "";
  if (/^(mailto:|tel:|javascript:|#)/i.test(href)) return null;
  let abs: URL;
  try {
    abs = new URL(href, base);
  } catch {
    return null;
  }
  if (abs.protocol !== "https:" && abs.protocol !== "http:") return null;
  abs.hash = "";
  if (!sameSiteOrApplicationHost(abs, base)) return null;
  if (/\.(jpe?g|png|gif|svg|css|js|zip|mp4|mp3)$/i.test(abs.pathname)) return null;
  const title = spacedText(el).slice(0, 200);
  if (title.length < 6 || SKIP_WORDS.test(title)) return null;
  if (!LEAD_WORDS.test(title) && !PATH_WORDS.test(abs.pathname.replace(/[-_/.]/g, " ")))
    return null;
  const key = urlKey(abs.toString());
  if (!key || seen.has(key)) return null;
  seen.add(key);
  const context = spacedText(el.parent).slice(0, 300);
  return { title, url: abs.toString(), context };
}

/** Plain text of a page (for re-verification excerpt checks). */
export function pageText(html: string): string {
  const doc = parseHtml(html);
  removeAll("script, style, noscript, iframe", doc);
  return text(first("body", doc)).replace(/\s+/g, " ").trim();
}

/** Whether a reviewer's evidence excerpt still appears on the page (normalized comparison). */
export function excerptStillPresent(html: string, excerpt: string | null | undefined): boolean {
  if (!excerpt) return true;
  const needle = normalizeText(excerpt).slice(0, 160);
  if (!needle) return true;
  return normalizeText(pageText(html)).includes(needle);
}

export { hostOf } from "@/lib/opportunities/normalize";
