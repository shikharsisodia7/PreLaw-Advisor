/**
 * Read an official opportunity page the way the Experience Finder pipeline does: the project's
 * crawler User-Agent, robots.txt respected (a disallowed path is reported, never fetched), no
 * bot-challenge workarounds, and a local page cache (.data/crawl-cache) so the curated loader
 * can compare evidence excerpts against the same copy.
 *
 *   npx tsx scripts/dev/opportunity-fetch.ts <url> [--max 8000] [--grep word,word] [--links]
 *                                                  [--refresh]
 *
 * Prints the HTTP status, final URL, retrieval time and the page's visible text. With --grep,
 * only sentences that contain one of the words (plus their neighbours) are printed. With
 * --links, links that look like programs are listed (same site or a known application system).
 */
import { loadEnv } from "../lib/load-env";

loadEnv();
process.env.CRAWL_CACHE_DIR ||= ".data/crawl-cache";
process.env.CRAWL_CACHE_TTL_HOURS ||= "168";

const { politeFetch } = await import("@/ingest/http");
const { extractLeads, pageText, pageTitle } = await import("@/ingest/opportunities/extract");

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const flag = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? (args[i + 1] ?? "") : null;
};
if (!url) {
  console.error("usage: opportunity-fetch.ts <url> [--max N] [--grep a,b] [--links] [--refresh]");
  process.exit(2);
}

const res = await politeFetch(url, {
  respectRobots: true,
  accept: /html|xml|text\/plain/i,
  retries: 1,
  timeoutMs: 30_000,
  maxBytes: 5 * 1024 * 1024,
  minHostIntervalMs: 2_000,
  cache: args.includes("--refresh") ? "refresh" : true,
});

if (!res.ok) {
  const http = res.status ? ` (HTTP ${res.status})` : "";
  console.log(`FETCH FAILED: ${res.code}${http}: ${res.message}`);
  console.log("Do not use this page as evidence. A blocked fetch is not evidence of anything.");
  process.exit(1);
}

const html = res.body.toString("utf8");
const text = pageText(html);
console.log(`HTTP ${res.status}`);
console.log(`final URL: ${res.finalUrl}`);
console.log(`retrieved: ${res.retrievedAt.toISOString()}`);
console.log(`title: ${pageTitle(html) ?? "(none)"}`);
console.log(`text length: ${text.length}`);
console.log("---");

const grep = flag("grep");
const max = Number(flag("max") ?? 8000) || 8000;
if (grep) {
  const words = grep
    .split(",")
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  const sentences = text.split(/(?<=[.!?])\s+/);
  const keep = new Set<number>();
  sentences.forEach((s, i) => {
    const l = s.toLowerCase();
    if (words.some((w) => l.includes(w))) for (const j of [i - 1, i, i + 1]) keep.add(j);
  });
  const out = [...keep]
    .filter((i) => i >= 0 && i < sentences.length)
    .sort((a, b) => a - b)
    .map((i) => sentences[i])
    .join(" ");
  console.log(out.slice(0, max));
} else {
  console.log(text.slice(0, max));
}

if (args.includes("--links")) {
  console.log("--- links");
  for (const l of extractLeads(html, res.finalUrl, 60)) console.log(`${l.title} -> ${l.url}`);
}
