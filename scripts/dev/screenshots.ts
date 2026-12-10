/**
 * Capture public pages at the four review widths for visual QA.
 *   npx tsx scripts/dev/screenshots.ts [baseUrl] [outDir]
 * Output goes to .data/ (gitignored). Also reports horizontal overflow and console errors.
 */
import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { launchBrowser } from "@/ingest/browser";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? ".data/shots";
const only = process.argv[4]?.split(",");

const PAGES: [string, string][] = [
  ["home", "/"],
  ["schools", "/schools"],
  ["schools-area", "/schools?area=immigration-law"],
  ["school", "/schools/santa-clara-university-law-school"],
  ["school-programs", "/schools/santa-clara-university-law-school?tab=programs"],
  ["school-areas", "/schools/santa-clara-university-law-school?tab=areas"],
  ["school-requirements", "/schools/santa-clara-university-law-school?tab=requirements"],
  ["areas", "/areas-of-law"],
  ["area", "/areas-of-law/immigration-law"],
  ["degrees", "/degrees"],
  ["majors", "/undergraduate-majors"],
  ["planner", "/planner"],
  ["costs-outcomes", "/costs-and-outcomes"],
  ["admissions-guide", "/admissions-guide"],
  [
    "compare",
    "/compare?schools=santa-clara-university-law-school,university-of-california-berkeley-school-of-law",
  ],
  ["methodology", "/methodology"],
  ["about", "/about"],
  ["sign-in", "/sign-in"],
  ["sign-up", "/sign-up"],
  ["not-found", "/nope"],
];
const WIDTHS = [390, 768, 1024, 1440];

/** Pixels of empty page below the footer (0 when there is no footer). */
function gapBelowFooter(page: Page): Promise<number> {
  return page.evaluate(() => {
    const f = document.querySelector("footer");
    return f
      ? Math.round(
          document.documentElement.scrollHeight -
            (f.getBoundingClientRect().bottom + window.scrollY),
        )
      : 0;
  });
}

/** Load one page, record its layout and HTTP problems, and save the screenshot. */
async function shootPage(page: Page, width: number, name: string, url: string, problems: string[]) {
  // Link prefetching keeps the network busy on pages with many links, so wait for load
  // and fonts rather than for the network to go quiet.
  const res = await page.goto(base + url, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 1) problems.push(`[${width}] ${name}: horizontal overflow ${overflow}px`);
  const status = res?.status() ?? 0;
  if (status >= 400 && name !== "not-found") problems.push(`[${width}] ${name}: HTTP ${status}`);
  const gap = await gapBelowFooter(page);
  if (gap > 4) problems.push(`[${width}] ${name}: ${gap}px of empty space below the footer`);
  await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
}

async function main() {
  fs.mkdirSync(out, { recursive: true }); // NOSONAR: local CLI; the path is the operator's own argument
  const browser = await launchBrowser();
  const problems: string[] = [];
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`[${width}] console: ${m.text().slice(0, 200)}`);
    });
    page.on("pageerror", (e) => problems.push(`[${width}] pageerror: ${e.message.slice(0, 200)}`));
    for (const [name, url] of PAGES) {
      if (only && !only.includes(name)) continue;
      await shootPage(page, width, name, url, problems);
    }
    await ctx.close();
  }
  await browser.close();
  console.info(problems.length ? problems.join("\n") : "No overflow, HTTP or console problems.");
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
