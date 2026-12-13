/**
 * Check a list of official URLs the way the Resource Library link checker does: the project's
 * crawler User-Agent, robots.txt respected, no retries past a refusal, no bot-challenge
 * workarounds. Prints one tab-separated line per URL: status, HTTP status, final URL, title,
 * first heading and meta description (or the refusal message).
 *
 *   npx tsx scripts/dev/check-urls.ts <url> [<url> ...]
 *   npx tsx scripts/dev/check-urls.ts --file urls.txt        (one URL per line, # comments)
 *
 * Use it before adding a resource or a career's professional organization. A blocked fetch is
 * not evidence that a page is gone; record it and move on.
 */
import { readFileSync } from "node:fs";
import { loadEnv } from "../lib/load-env";

loadEnv();

const { checkResourceUrl } = await import("@/ingest/resources/check");

const args = process.argv.slice(2);
const fileAt = args.indexOf("--file");
const urls =
  fileAt >= 0
    ? readFileSync(args[fileAt + 1]!, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))
    : args.filter((a) => !a.startsWith("--"));
if (!urls.length) {
  console.error("usage: check-urls.ts <url> [...] | --file urls.txt");
  process.exit(2);
}

const clean = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
for (const url of urls) {
  const c = await checkResourceUrl(url);
  console.log(
    [
      c.status,
      c.httpStatus ?? "-",
      url,
      c.finalUrl ?? "-",
      clean(c.title) || "-",
      clean(c.heading) || "-",
      clean(c.description).slice(0, 200) || "-",
      clean(c.message) || "",
    ].join("\t"),
  );
}
