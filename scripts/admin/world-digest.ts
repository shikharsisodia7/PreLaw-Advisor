/**
 * Prepare a reading list for hand verification of world law schools' admissions facts.
 *
 *   npx tsx scripts/admin/world-digest.ts <out-dir> [--countries KE,GB] [--limit N] [--per-file 12]
 *
 * For each listed school with an official website, the script reads the school's own pages
 * (robots.txt respected, polite rate, cached), follows links that look like admissions pages, and
 * prints the sentences a reviewer needs, each with an id such as "P2.14". A fact is then recorded
 * by pointing at the sentence that states it (see world-record.ts), so the evidence is always the
 * page's own words. Only English wording is matched; pages in other languages yield nothing and
 * the school stays "Not recorded".
 */
import { findAnchors, replaceTags } from "@/lib/linear-text";
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";
import type { FetchSuccess } from "@/ingest/http";

loadEnv();

// A remote server that closes its socket mid-response can raise an assertion inside Node's
// HTTP client after the request has already been handled. It must not end the whole run.
process.on("uncaughtException", (err) => console.error(`ignored: ${err.message}`));
process.on("unhandledRejection", (err) => console.error(`ignored: ${String(err)}`));
process.env.CRAWL_CACHE_DIR ||= ".data/crawl-cache";

const args = process.argv.slice(2);
const outDir = args[0] ?? "";
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!outDir || outDir.startsWith("--")) {
  console.error("Usage: npx tsx scripts/admin/world-digest.ts <out-dir> [--countries KE,GB]");
  process.exit(2);
}

const WANTED: [RegExp, number][] = [
  [/admission|admit|apply|application|entry|enrol|enroll|prospective/i, 5],
  [/requirement|criteria|eligib|how[-\s_]*to/i, 4],
  [/llb|ll\.b|law[-\s_]*degree|undergraduate|bachelor|jd|j\.d|juris|programme|program|course/i, 3],
  [/fee|deadline|dates|intake/i, 2],
];
const UNWANTED = new RegExp(
  [
    "news",
    "event",
    "blog",
    "alumni",
    "giving",
    "library",
    "career",
    "calendar",
    "login",
    "contact",
    "research",
    "staff",
    "faculty-members",
    "people",
    "donat",
    "press",
    "media",
    "video",
    "podcast",
    "gallery",
    "jobs",
    "vacanc",
    "tender",
    "covid",
    "accommodation",
    "housing",
    "sport",
    String.raw`\.pdf`,
    String.raw`\.docx?`,
  ].join("|"),
  "i",
);
const KEEP = new RegExp(
  [
    "admission",
    "entry requirement",
    "entry qualification",
    "require",
    "eligib",
    "apply",
    "application",
    "deadline",
    "closing date",
    "fee",
    "IELTS",
    "TOEFL",
    "LNAT",
    "LSAT",
    String.raw`GRE\b`,
    String.raw`A[-\s]?level`,
    "baccalaur",
    "matric",
    "secondary school",
    "high school",
    "diploma",
    "degree",
    String.raw`LL\.?B`,
    String.raw`LL\.?M`,
    String.raw`J\.?D\b`,
    "bachelor",
    "grade",
    "GPA",
    "percent",
    "points",
    "interview",
    "personal statement",
    "reference",
    "recommendation",
    "English",
    "language",
    String.raw`years?\b`,
    "semester",
    "intake",
  ].join("|"),
  "i",
);
const CORE = /admission|entry|require|eligib|apply|application/i;

type Page = { n: number; url: string; retrievedAt: string; title: string; sentences: string[] };
type SchoolEntry = { name: string; country: string; pages: Page[] };
type SameSite = (a: string, b: string) => boolean;

/** A link's path, decoded when it can be, followed by its text: what the patterns are tested on. */
function linkHay(u: URL, text: string): string {
  let hay = u.pathname;
  try {
    hay = decodeURIComponent(u.pathname);
  } catch {
    // keep the raw path
  }
  return `${hay} ${text}`;
}

/** The address a link points to, when it is a web page on the same site. */
function linkTarget(rawHref: string, base: string, sameSite: SameSite): URL | null {
  const href = rawHref.trim();
  if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) return null;
  let u: URL;
  try {
    u = new URL(href, base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !sameSite(u.toString(), base)) return null;
  u.hash = "";
  return u;
}

/** How strongly a link suggests an admissions page. */
function linkScore(hay: string): number {
  let score = 0;
  for (const [p, w] of WANTED) if (p.test(hay)) score += w;
  return score;
}

/** The links on a page that look like admissions pages, best first. */
function pageLinks(html: string, base: string, sameSite: SameSite): string[] {
  const out = new Map<string, number>();
  for (const a of findAnchors(html)) {
    const u = linkTarget(a.href, base, sameSite);
    if (!u) continue;
    const text = replaceTags(a.inner, " ").replace(/\s+/g, " ").trim().slice(0, 100);
    const hay = linkHay(u, text);
    if (UNWANTED.test(hay)) continue;
    const score = linkScore(hay);
    if (score < 5) continue;
    const key = u.toString();
    out.set(key, Math.max(out.get(key) ?? 0, score));
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1]).map(([url]) => url);
}

/** The sentences of a page worth printing, without ones already printed for the school. */
function keptSentences(all: string[], said: Set<string>): string[] {
  return [...new Set(all.filter((t) => KEEP.test(t)))]
    .filter((t) => !said.has(t) && t.length < 600)
    .slice(0, 60);
}

/** The page's <title>, on one line and at most 90 characters. */
function pageTitle(html: string): string {
  return (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

/** A sentence as printed in the digest, cut at 300 characters. */
function clipped(t: string): string {
  return t.length > 300 ? `${t.slice(0, 300)}…` : t;
}

/** The text of one digest file for the given schools. */
function digestText(ids: string[], index: Record<string, SchoolEntry>): string {
  let out = "";
  for (const id of ids) {
    const e = index[id]!;
    out += `\n##### ${id} | ${e.name} | ${e.country}\n`;
    for (const p of e.pages) {
      out += `P${p.n} ${p.url} "${p.title}"\n`;
      p.sentences.forEach((t, i) => (out += `  P${p.n}.${i + 1} ${clipped(t)}\n`));
    }
  }
  return out;
}

async function main() {
  const { getDb, getPool } = await import("@/lib/db/client");
  const { sql } = await import("drizzle-orm");
  const { politeFetch } = await import("@/ingest/http");
  const { htmlToText, sentences } = await import("@/ingest/admissions/extract");
  const { sameSite } = await import("@/ingest/admissions/discover");

  const countries = opt("--countries")
    ?.split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  const limit = Number(opt("--limit") ?? 100000);
  const perFile = Number(opt("--per-file") ?? 12);
  const db = getDb();
  const rows = await db.execute<{
    wikidata_id: string;
    name: string;
    country_name: string;
    website_url: string;
  }>(sql`
    select w.wikidata_id, w.name, w.country_name, w.website_url
    from world_law_schools w
    where w.website_url is not null and w.matched_law_school_id is null
      and not exists (select 1 from world_school_facts f where f.world_school_id = w.id)
      ${
        countries?.length
          ? sql`and w.country_code in (${sql.join(
              countries.map((c) => sql`${c}`),
              sql`, `,
            )})`
          : sql``
      }
    order by w.country_name, w.name limit ${limit}`);

  const fetchOpts = {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 0,
    timeoutMs: 25_000,
    maxBytes: 3_000_000,
    cache: true as const,
  };

  const links = (html: string, base: string) => pageLinks(html, base, sameSite);

  const index: Record<string, SchoolEntry> = {};
  const failures: string[] = [];
  const lanes = 4;
  const queues: (typeof rows.rows)[] = Array.from({ length: lanes }, () => []);
  rows.rows.forEach((r, i) => queues[i % lanes]!.push(r));

  /**
   * The page to print, or null when it says too little. Links on the first two pages are queued
   * whether or not the page itself is kept.
   */
  function readPage(
    res: FetchSuccess,
    i: number,
    crawl: { queue: string[]; said: Set<string>; n: number },
  ): Page | null {
    const html = res.body.toString("utf8");
    const kept = keptSentences(sentences(htmlToText(html)), crawl.said);
    if (i < 2) for (const l of links(html, res.finalUrl).slice(0, 8)) crawl.queue.push(l);
    if (kept.length < 4 || !CORE.test(kept.join(" "))) return null;
    for (const t of kept) crawl.said.add(t);
    return {
      n: crawl.n,
      url: res.finalUrl,
      retrievedAt: res.retrievedAt.toISOString(),
      title: pageTitle(html),
      sentences: kept,
    };
  }

  /** Read one school's pages and record the ones worth printing. */
  async function readSchool(s: (typeof rows.rows)[number]) {
    const home = await politeFetch(s.website_url, fetchOpts);
    if (!home.ok) {
      const status = home.status ? ` ${home.status}` : "";
      failures.push(`${s.wikidata_id}\t${s.name}\t${home.code}${status}`);
      return;
    }
    const pages: Page[] = [];
    const said = new Set<string>();
    const queue = [home.finalUrl, ...links(home.body.toString("utf8"), home.finalUrl)];
    const done = new Set<string>();
    for (let i = 0; i < queue.length && pages.length < 6 && i < 14; i++) {
      const url = queue[i]!;
      if (done.has(url.replace(/\/$/, ""))) continue;
      done.add(url.replace(/\/$/, ""));
      const res = i === 0 ? home : await politeFetch(url, fetchOpts);
      if (!res.ok) continue;
      const page = readPage(res, i, { queue, said, n: pages.length + 1 });
      if (page) pages.push(page);
    }
    index[s.wikidata_id] = { name: s.name, country: s.country_name, pages };
  }

  await Promise.all(
    queues.map(async (batch) => {
      for (const s of batch) {
        try {
          await readSchool(s);
        } catch (err) {
          failures.push(
            `${s.wikidata_id}\t${s.name}\t${err instanceof Error ? err.message : "error"}`,
          );
        }
      }
    }),
  );

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "digest.index.json"), JSON.stringify(index));
  fs.writeFileSync(path.join(outDir, "digest.failed.txt"), failures.join("\n") + "\n");
  const ids = Object.keys(index)
    .filter((k) => index[k]!.pages.length)
    .sort((a, b) => index[a]!.country.localeCompare(index[b]!.country) || a.localeCompare(b));
  for (let f = 0; f * perFile < ids.length; f++) {
    const out = digestText(ids.slice(f * perFile, (f + 1) * perFile), index);
    fs.writeFileSync(path.join(outDir, `digest.${f + 1}.txt`), out);
  }
  console.info(
    `${rows.rows.length} schools with a website, ${ids.length} with readable pages, ${failures.length} not readable. Files: ${Math.ceil(ids.length / perFile)}`,
  );
  await getPool().end();
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
