/**
 * Prepare a reading list for hand verification of current-cycle admissions requirements.
 *
 *   npx tsx scripts/admin/admissions-digest.ts <out-dir> [--school <slug>] [--all] [--per-file 12]
 *     [--slugs a,b,c] [--starts starts.json] [--max-sentences 50] [--browser] [--focus]
 *
 * --render reads every page that the plain request fetched again in the browser, for sites built
 * by scripts. On its own it never reads a page the site refused; add --browser for that.
 * --focus prints only the sentences that bear on the dimensions still unresolved for the school,
 * for a second reading of long pages.
 *
 * --starts names the pages to begin from for a school whose recorded admissions link is wrong
 * ({ "<slug>": ["https://..."] }). --browser reads a page in installed Chrome when the site
 * refuses the crawler with a 403. robots.txt is read in the same browser and still decides:
 * a disallowed path, an unreadable robots.txt or a challenge page leaves the school blocked.
 *
 * For every active school with an unresolved admissions dimension, the script reads the
 * school's own first-year J.D. application pages (robots.txt respected, polite rate, cached),
 * stores each page as a snapshot, and prints the sentences a reviewer needs, each with an id
 * such as "P2.14". The reviewer records a value by pointing at the sentence that states it
 * (see admissions-record.ts), so evidence is always the page's own words.
 *
 * Writes <out-dir>/digest.N.txt (to read) and <out-dir>/digest.index.json (sentence store).
 */
import { findAnchors, replaceTags } from "@/lib/linear-text";
import fs from "node:fs";
import path from "node:path";
import { withinSchoolSite as withinSite } from "@/ingest/programs/extract";
import { loadEnv } from "../lib/load-env";
import { ordinal } from "@/lib/compare";
import type { FetchFailure } from "@/ingest/http";

loadEnv();
process.env.CRAWL_CACHE_DIR ||= ".data/crawl-cache";

const args = process.argv.slice(2);
const outDir = args[0] ?? "";
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!outDir || outDir.startsWith("--")) {
  console.error("Usage: npx tsx scripts/admin/admissions-digest.ts <out-dir> [--school <slug>]");
  process.exit(2);
}

const startsFile = opt("--starts");
const STARTS: Record<string, string[]> = startsFile
  ? (JSON.parse(fs.readFileSync(startsFile, "utf8")) as Record<string, string[]>)
  : {};
const ONLY = opt("--slugs")?.split(",").filter(Boolean);
const MAX_SENTENCES = Number(opt("--max-sentences") ?? 50);
const USE_BROWSER = args.includes("--browser");
const FOCUS = args.includes("--focus");
/** Read every page in the browser, for sites that build their pages with scripts. */
const RENDER = args.includes("--render");
const FOCUS_ON: Record<string, RegExp> = {
  applicationRequirements:
    /application fee|fee waiver|waive|no (application )?fee|credential assembly|\bCAS\b|r[ée]sum[ée]|\bCV\b|interview|rolling/i,
  applicationDeadline: new RegExp(
    [
      "deadline",
      "applications? (open|opens|due|must|will be accepted|are accepted)",
      "apply by",
      "must be (submitted|received|completed)",
      "early decision",
      "early action",
      "priority",
      "rolling",
      String.raw`\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b`,
      "no later than",
      "fecha l[ií]mite",
      String.raw`\d{1,2} de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)`,
    ].join("|"),
    "i",
  ),
  testPolicy: /\bLSAT\b|\bGRE\b|JD[-\s]?Next|\bGMAT\b/i,
  essays:
    /personal statement|addend|optional (essay|statement)|diversity statement|supplemental|essay|why [A-Z]|page(s)? (limit|maximum|in length)|double[-\s]spaced|words/i,
  recommendations: /recommend/i,
};
const CHALLENGE =
  /just a moment|access denied|attention required|pardon our interruption|are you a (robot|human)|captcha|request blocked|verify you are human/i;

/** Pages for other applicants or other degrees, and pages that are not about applying. */
const NOT_JD_FIRST_YEAR = new RegExp(
  "(" +
    [
      String.raw`ll\.?m`,
      String.raw`s\.?j\.?d`,
      String.raw`j\.?s\.?d`,
      String.raw`\bmls\b`,
      String.raw`\bmsl\b`,
      String.raw`\bmjur`,
      String.raw`\bm\.?j\b`,
      "master",
      "graduate-",
      String.raw`\/graduate`,
      "undergrad",
      "freshman",
      "first-year-students",
      "transfer",
      "visiting",
      "visitor",
      "international-(students|applicants)",
      "military",
      "veteran",
      "audit",
      "non-?jd",
      "certificate",
      "online-(programs|degrees)",
      "readmi",
      "re-admi",
      "admitted",
      "accepted",
      "deposit",
      "scholarship",
      "financial",
      "tuition",
      "cost",
      "housing",
      "tour",
      "visit",
      "event",
      "news",
      "blog",
      "stories",
      "profile",
      "alumni",
      "giving",
      "faculty",
      "staff",
      "library",
      "career",
      "clinic",
      "calendar",
      "login",
      "directory",
      "contact",
      "podcast",
      "video",
      "class-profile",
      "statistics",
      "consumer",
      "aba-required",
      "509",
      "diversity-",
      "pipeline",
      "pre-law",
      "prelaw",
      "summer",
      String.raw`3\+3`,
      "3-3",
      "bar-",
    ].join("|") +
    ")",
  "i",
);

const WANTED: [RegExp, number][] = [
  [/how[-\s_]*to[-\s_]*apply|apply(ing)?[-\s_]*(now|to)?|application/i, 5],
  [/j\.?d\.?[-\s_/]*(admission|applicant|program|application)/i, 5],
  [/first[-\s_]*year|1l[-\s_]*applicant|entering/i, 4],
  [/requirement|instruction|checklist|component|material/i, 4],
  [/deadline|dates|timeline/i, 4],
  [/faq|frequently/i, 3],
  [/admission/i, 3],
  [/prospective|future/i, 1],
];

const KEEP = new RegExp(
  [
    "application fee",
    "fee waiver",
    "waive",
    "no (application )?fee",
    "credential assembly",
    String.raw`\bCAS\b`,
    "r[ée]sum[ée]",
    String.raw`\bCV\b`,
    "interview",
    "rolling",
    "recommendation",
    String.raw`\bLSAT\b`,
    String.raw`\bGRE\b`,
    String.raw`JD[-\s]?Next`,
    String.raw`\bGMAT\b`,
    "deadline",
    "applications? (are )?(open|opens|due|must|will be accepted|are accepted)",
    "final date",
    "accept (an )?applications?",
    "apply by",
    "must be (submitted|received|completed)",
    "personal statement",
    "addend",
    "optional (essay|statement)",
    "diversity statement",
    "supplemental",
    "why [A-Z]",
    "page(s)? (limit|maximum|in length)",
    String.raw`double[-\s]spaced`,
    "words",
    "early decision",
    "early action",
    "priority",
    "binding",
    String.raw`fall 20\d\d`,
    String.raw`20\d\d[-–]20?\d\d`,
    "no later than",
    "fecha l[ií]mite",
    String.raw`\d{1,2} de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)`,
  ].join("|"),
  "i",
);

/**
 * Pages that print a date as a heading and the deadlines under it as a list ("<h3>February
 * 15</h3><ul><li>Deadline for ... applications</li>") would lose the date when split into
 * sentences. Each list item gets the heading's date in front, so the sentence a reviewer cites
 * prints both the date and what it is for.
 */
function dateHeadingLists(html: string): string {
  return html.replace(
    new RegExp(
      String.raw`<(h[2-6]|dt|strong|b)\b[^>]*>\s*((?:` +
        [
          "January",
          "February",
          "March",
          "April",
          "May",
          "June",
          "July",
          "August",
          "September",
          "October",
          "November",
          "December",
        ].join("|") +
        String.raw`)\s+\d{1,2}(?:,\s*\d{4})?)\s*<\/\1>\s*(?:<\/?(?:dd|div|p)\b[^>]*>\s*)*<ul\b[^>]*>([\s\S]*?)<\/ul>`,
      "gi",
    ),
    (_m, tag: string, date: string, items: string) => {
      const dated = `<li$1>${date} — `;
      return `<${tag}>${date}</${tag}><ul>${items.replace(/<li\b([^>]*)>/gi, dated)}</ul>`;
    },
  );
}

/** A malformed escape in a link must not stop the run. */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/**
 * Whether a page belongs to the law school rather than to its university. A law school on its
 * own host owns every path; one inside a university site owns its own section.
 */
function lawPage(u: URL, site: string): boolean {
  if (withinSite(u.toString(), site)) return true;
  return (
    /law|derecho|juris/i.test(u.hostname.split(".")[0] ?? "") ||
    /\/(law|school-of-law|college-of-law|derecho)(\/|$)/i.test(u.pathname)
  );
}

/** A page worth reading says something about the application itself. */
const CORE =
  /\bLSAT\b|credential assembly|personal statement|application fee|letters? of recommendation|application deadline|deadline to apply|deadline for receipt|applications? (open|opens|due)|final date/i;

type PageOut = {
  n: number;
  url: string;
  snapshotId: string | null;
  title: string;
  mentionsCycle: boolean;
  /** The page names an earlier cycle and not this one, so its dates may be from last year. */
  mentionsEarlierCycle: boolean;
  sentences: string[];
};

type SchoolEntry = { name: string; unresolved: string[]; pages: PageOut[] };

/** Which cycle a page names, as printed after its address. */
function cycleTag(p: PageOut, label: string): string {
  if (p.mentionsCycle) return `[names the ${label} cycle]`;
  if (p.mentionsEarlierCycle) return "[NAMES AN EARLIER CYCLE ONLY]";
  return "[cycle not named]";
}

/** A sentence as printed in the digest, cut at 330 characters. */
function clipped(t: string): string {
  return t.length > 330 ? `${t.slice(0, 330)}…` : t;
}

/** The text of one digest file for the given schools. */
function digestText(slugs: string[], index: Record<string, SchoolEntry>, label: string): string {
  let out = "";
  for (const slug of slugs) {
    const e = index[slug]!;
    out += `\n##### ${slug} | ${e.name} | unresolved: ${e.unresolved.join(", ")}\n`;
    for (const p of e.pages) {
      out += `P${p.n} ${p.url} ${cycleTag(p, label)} "${p.title}"\n`;
      p.sentences.forEach((t, i) => {
        out += `  P${p.n}.${i + 1} ${clipped(t)}\n`;
      });
    }
  }
  return out;
}

/** The current-cycle and earlier-cycle patterns for an entry year. */
function cyclePatterns(entryYear: number): { cycleRe: RegExp; earlierRe: RegExp } {
  const cycleRe = new RegExp(
    String.raw`(fall\s+${entryYear}|${entryYear - 1}\s*[-–/]\s*(?:20)?${String(entryYear).slice(2)}|class (of|entering in) ${entryYear})`,
    "i",
  );
  const earlierRe = new RegExp(
    String.raw`(fall\s+${entryYear - 1}|${entryYear - 2}\s*[-–/]\s*(?:20)?${String(entryYear - 1).slice(2)})`,
    "i",
  );
  return { cycleRe, earlierRe };
}

/** The sentences of a page worth printing, without ones already printed for the school. */
function keptSentences(all: string[], unresolved: string[], said: Set<string>): string[] {
  const focus = unresolved.map((d) => FOCUS_ON[d]).filter((r): r is RegExp => !!r);
  return [...new Set(all.filter((t) => KEEP.test(t)))]
    .filter((t) => !FOCUS || focus.some((r) => r.test(t)))
    .filter((t) => !said.has(t))
    .slice(0, MAX_SENTENCES);
}

/** The page's <title>, on one line and at most 90 characters. */
function pageTitle(html: string): string {
  return (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

type SameSite = (a: string, b: string) => boolean;

/** The address a link points to, when it is a law-school HTML page on the same site. */
function linkTarget(rawHref: string, base: string, site: string, sameSite: SameSite): URL | null {
  const href = rawHref.trim();
  if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) return null;
  let u: URL;
  try {
    u = new URL(href, base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || /\.(pdf|docx?|xlsx?|jpg|png|zip)$/i.test(u.pathname))
    return null;
  u.hash = "";
  u.search = "";
  if (!sameSite(u.toString(), base) || !lawPage(u, site)) return null;
  return u;
}

/** How strongly a link's address and text suggest a first-year J.D. application page. */
function linkScore(hay: string): number {
  let score = 0;
  for (const [p, w] of WANTED) if (p.test(hay)) score += w;
  return score;
}

type Link = { url: string; text: string; score: number };

/** Queue up to eight links from a page one level deeper, skipping ones read or queued. */
function queueLinks(
  found: Link[],
  depth: number,
  queue: (Link & { depth: number })[],
  done: Set<string>,
): void {
  for (const l of found.slice(0, 8)) {
    if (!done.has(l.url.replace(/\/$/, "")) && !queue.some((q) => q.url === l.url))
      queue.push({ ...l, depth: depth + 1 });
  }
}

/** The links on a page worth following, best first. */
function pageLinks(html: string, base: string, site: string, sameSite: SameSite): Link[] {
  const out = new Map<string, Link>();
  for (const a of findAnchors(html)) {
    const u = linkTarget(a.href, base, site, sameSite);
    if (!u) continue;
    const url = u.toString();
    const text = replaceTags(a.inner, " ").replace(/\s+/g, " ").trim().slice(0, 100);
    const hay = `${safeDecode(u.pathname)} ${text}`;
    if (NOT_JD_FIRST_YEAR.test(hay)) continue;
    const score = linkScore(hay);
    if (score < 4) continue;
    const prev = out.get(url);
    if (!prev || prev.score < score) out.set(url, { url, text, score });
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}

/** A failure that a browser may get past: a refusal of the crawler or an unverifiable chain. */
function refusedCrawler(res: FetchFailure): boolean {
  return (
    (res.code === "http_error" && (res.status === 403 || res.status === 404)) ||
    res.code === "robots_disallowed" ||
    res.code === "network"
  );
}

/** "<code> <status>" for a failed start page. */
function failureLabel(res: FetchFailure): string {
  return res.status ? `${res.code} ${res.status}` : res.code;
}

async function main() {
  const { getDb, getPool } = await import("@/lib/db/client");
  const { sql } = await import("drizzle-orm");
  const http = await import("@/ingest/http");
  const { parseRobots, isPathAllowed, USER_AGENT } = http;
  const { htmlToText, joinDateLines, sentences } = await import("@/ingest/admissions/extract");
  const { sameSite } = await import("@/ingest/admissions/discover");
  const { ensureDataSource, saveSnapshot, startRun, finishRun } = await import("@/ingest/store");
  const { SOURCES } = await import("@/ingest/sources");
  const { currentCycle } = await import("@/lib/cycles");

  const db = getDb();
  const info = currentCycle();
  const { cycleRe, earlierRe } = cyclePatterns(info.entryYear);
  const school = opt("--school");
  const rows = await db.execute<{
    id: string;
    slug: string;
    name: string;
    website_url: string;
    admissions_url: string | null;
    unresolved: string[];
  }>(sql`
    select s.id, s.slug, s.name, s.website_url, s.admissions_url,
      coalesce(array(
        select d from unnest(array['applicationRequirements','applicationDeadline','testPolicy','essays','recommendations']) d
        where not exists (
          select 1 from school_coverage_states cs join admissions_cycles c on c.id = cs.cycle_id
          where cs.law_school_id = s.id and cs.dimension = d and c.label = ${info.label}
            and cs.state like 'verified%')
      ), '{}') as unresolved
    from law_schools s
    where s.directory_status = 'active' and s.website_url is not null
    order by s.slug`);
  const targets = rows.rows.filter(
    (r) =>
      (school ? r.slug.includes(school) : true) &&
      (ONLY ? ONLY.includes(r.slug) : true) &&
      (args.includes("--all") || r.unresolved.length > 0),
  );

  const ctx = await startRun(db, "admissions", { digest: true }, { log: () => undefined });
  const src = await ensureDataSource(db, SOURCES.schoolWebsite);
  const fetchOpts = {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
    cache: true as const,
  };

  type Browser = import("@playwright/test").Browser;
  const chrome: { p: Promise<Browser> | null } = { p: null };
  const browserRobots = new Map<string, Promise<import("@/ingest/http").RobotsRules | null>>();
  const lastVisit = new Map<string, number>();
  const viaBrowser = new Set<string>();

  async function browserGet(url: string): Promise<{
    status: number;
    html: string;
    text: string;
    finalUrl: string;
    title: string;
  } | null> {
    chrome.p ??= import("@/ingest/browser").then(({ launchBrowser }) =>
      launchBrowser({
        channel: process.env.CRAWLER_BROWSER_CHANNEL || "chrome",
        headless: process.env.CRAWLER_BROWSER_HEADLESS === "1",
      }),
    );
    const host = new URL(url).host;
    const wait = (lastVisit.get(host) ?? 0) + 2500 - Date.now();
    lastVisit.set(host, Date.now() + Math.max(wait, 0));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const page = await (await chrome.p).newPage();
    try {
      await page.setExtraHTTPHeaders({ "X-Crawler-Contact": USER_AGENT });
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.waitForTimeout(1500);
      return {
        status: res?.status() ?? 0,
        html: await page.content(),
        text: await page.evaluate(() => document.body?.innerText ?? ""),
        finalUrl: page.url(),
        title: await page.title(),
      };
    } catch {
      return null;
    } finally {
      await page.close();
    }
  }

  /** robots.txt as the browser receives it. Null means it could not be read, so nothing is. */
  function robotsInBrowser(origin: string) {
    let p = browserRobots.get(origin);
    if (!p) {
      p = (async () => {
        const r = await browserGet(`${origin}/robots.txt`);
        if (!r) return null;
        if (r.status === 404 || r.status === 410)
          return { allow: [], disallow: [], crawlDelayMs: null };
        if (r.status !== 200 || CHALLENGE.test(r.title)) return null;
        return parseRobots(r.text);
      })();
      browserRobots.set(origin, p);
    }
    return p;
  }

  async function politeFetch(
    url: string,
    o: Parameters<typeof http.politeFetch>[1],
  ): Promise<import("@/ingest/http").FetchResult> {
    const res = await http.politeFetch(url, o);
    if (res.ok && RENDER) {
      // robots.txt was already honoured by the plain request above.
      const got = await browserGet(url);
      if (got?.status !== 200 || CHALLENGE.test(got.title)) return res;
      viaBrowser.add(got.finalUrl);
      return { ...res, finalUrl: got.finalUrl, body: Buffer.from(got.html, "utf8") };
    }
    if (res.ok || !USE_BROWSER) return res;
    // A refusal of the crawler, or a certificate chain Node cannot verify (which also makes
    // robots.txt unreadable and is reported as disallowed). Chrome reads robots.txt itself.
    if (!refusedCrawler(res)) return res;
    const u = new URL(url);
    const rules = await robotsInBrowser(u.origin);
    if (!rules) return res;
    if (!isPathAllowed(rules, u.pathname + u.search))
      return { ...res, code: "robots_disallowed", message: "Disallowed by robots.txt" };
    const got = await browserGet(url);
    if (got?.status !== 200 || CHALLENGE.test(got.title) || got.html.length < 2000) return res;
    viaBrowser.add(got.finalUrl);
    return {
      ok: true,
      url,
      finalUrl: got.finalUrl,
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: Buffer.from(got.html, "utf8"),
      retrievedAt: new Date(),
    };
  }

  const links = (html: string, base: string, site: string) => pageLinks(html, base, site, sameSite);

  const index: Record<string, SchoolEntry> = {};
  const blockedList: string[] = [];
  const lanes = 4;
  const queues: (typeof targets)[] = Array.from({ length: lanes }, () => []);
  targets.forEach((t, i) => queues[i % lanes]!.push(t));

  await Promise.all(
    queues.map(async (batch) => {
      for (const s of batch) {
        try {
          await readSchool(s);
        } catch (err) {
          console.error(`${s.slug}: ${err instanceof Error ? err.message : String(err)}`);
          index[s.slug] = { name: s.name, unresolved: s.unresolved, pages: [] };
        }
      }
    }),
  );

  type Target = (typeof targets)[number];
  type Candidate = Link & { depth: number };

  /** Fetch the start pages and queue the links found on them. */
  async function readStarts(s: Target, given: string[] | undefined) {
    const starts = given ?? [s.admissions_url, s.website_url].filter((u): u is string => !!u);
    const queue: Candidate[] = [];
    let blocked = "";
    for (const start of starts) {
      const home = await politeFetch(start, fetchOpts);
      if (!home.ok) {
        blocked = failureLabel(home);
        continue;
      }
      for (const l of links(home.body.toString("utf8"), home.finalUrl, s.website_url).slice(0, 10))
        queue.push({ ...l, depth: 1 });
      // The recorded admissions page is itself worth reading.
      if (given || (start === s.admissions_url && !NOT_JD_FIRST_YEAR.test(new URL(start).pathname)))
        queue.unshift({ url: home.finalUrl, text: "Admissions", score: 99, depth: 0 });
    }
    return { queue, blocked };
  }

  /** Read one queued page; returns the page to print, or null when it says nothing useful. */
  async function readCandidate(
    s: Target,
    given: string[] | undefined,
    c: Candidate,
    crawl: { queue: Candidate[]; done: Set<string>; said: Set<string>; n: number },
  ): Promise<PageOut | null> {
    const { queue, done, said } = crawl;
    const res = await politeFetch(c.url, fetchOpts);
    if (!res.ok) return null;
    // A start page the reviewer named is read even if its address looks program-specific.
    if (!(given && c.depth === 0) && NOT_JD_FIRST_YEAR.test(new URL(res.finalUrl).pathname))
      return null;
    const html = res.body.toString("utf8");
    // Keep a table row on one line ("Deadline — Jan 15") so a date stays with its label.
    const text = htmlToText(dateHeadingLists(html).replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, " — "));
    const kept = keptSentences(sentences(joinDateLines(text)), s.unresolved, said);
    if (c.depth < 2) queueLinks(links(html, res.finalUrl, s.website_url), c.depth, queue, done);
    if (kept.length < 3 || !CORE.test(kept.join(" "))) return null;
    for (const t of kept) said.add(t);
    const title = pageTitle(html);
    const label = title || c.text || "admissions page";
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `${s.name} — ${label}`,
      lawSchoolId: s.id,
      effectiveCycle: info.label,
      parserVersion: viaBrowser.has(res.finalUrl)
        ? "reviewer-digest-browser-v1"
        : "reviewer-digest-v1",
    });
    return {
      n: crawl.n,
      url: res.finalUrl,
      snapshotId,
      title,
      mentionsCycle: cycleRe.test(text),
      mentionsEarlierCycle: !cycleRe.test(text) && earlierRe.test(text),
      sentences: kept,
    };
  }

  async function readSchool(s: Target) {
    const given = STARTS[s.slug];
    const { queue, blocked } = await readStarts(s, given);
    const pages: PageOut[] = [];
    const said = new Set<string>();
    queue.sort((a, b) => b.score - a.score);
    const done = new Set<string>();
    for (let i = 0; i < queue.length && pages.length < 10 && i < 40; i++) {
      const c = queue[i]!;
      const key = c.url.replace(/\/$/, "");
      if (done.has(key)) continue;
      done.add(key);
      const page = await readCandidate(s, given, c, { queue, done, said, n: pages.length + 1 });
      if (page) pages.push(page);
    }
    if (!pages.length && blocked) blockedList.push(`${s.slug}\t${blocked}\t${s.website_url}`);
    index[s.slug] = { name: s.name, unresolved: s.unresolved, pages };
  }
  await finishRun(ctx);
  if (chrome.p) await (await chrome.p).close();

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "digest.index.json"), JSON.stringify(index));
  fs.writeFileSync(path.join(outDir, "digest.blocked.txt"), blockedList.join("\n") + "\n");
  const perFile = Number(opt("--per-file") ?? 12);
  const slugs = Object.keys(index)
    .filter((k) => index[k]!.pages.length > 0)
    .sort(ordinal);
  for (let f = 0; f * perFile < slugs.length; f++) {
    const out = digestText(slugs.slice(f * perFile, (f + 1) * perFile), index, info.label);
    fs.writeFileSync(path.join(outDir, `digest.${f + 1}.txt`), out);
  }
  const none = Object.keys(index).filter((k) => index[k]!.pages.length === 0);
  fs.writeFileSync(path.join(outDir, "digest.nopages.txt"), none.join("\n") + "\n");
  console.info(
    `${targets.length} schools, ${slugs.length} with pages, ${none.length} without (${blockedList.length} blocked, ${viaBrowser.size} pages read in the browser). Files: ${Math.ceil(slugs.length / perFile)}`,
  );
  await getPool().end();
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
