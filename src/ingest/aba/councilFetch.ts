import fs from "node:fs";
import path from "node:path";
import { politeFetch, type FetchSuccess, USER_AGENT } from "../http";

type CouncilPageResult =
  | { ok: true; page: FetchSuccess; via: "http" | "browser" | "file" }
  | { ok: false; message: string };

/** Load the page in a real Chrome instance. Returns null if the challenge never cleared. */
async function fetchViaBrowser(url: string): Promise<FetchSuccess | null> {
  const { launchBrowser } = await import("../browser");
  const headless = process.env.CRAWLER_BROWSER_HEADLESS === "1";
  const browser = await launchBrowser({
    channel: process.env.CRAWLER_BROWSER_CHANNEL || "chrome",
    headless,
    args: ["--disable-blink-features=AutomationControlled"],
  });
  try {
    const page = await browser.newPage({ userAgent: undefined });
    await page.setExtraHTTPHeaders({ "X-Crawler-Contact": USER_AGENT });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    for (let i = 0; i < 30 && /just a moment/i.test(await page.title()); i++)
      await page.waitForTimeout(1000);
    await page.waitForTimeout(2000);
    const html = await page.content();
    if (/just a moment/i.test(await page.title())) return null;
    return {
      ok: true,
      url,
      finalUrl: page.url(),
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: Buffer.from(html, "utf8"),
      retrievedAt: new Date(),
    };
  } finally {
    await browser.close();
  }
}

/**
 * Try the browser. A failure is final only when there is no saved-HTML fallback; otherwise
 * (and when the challenge never cleared) null lets the caller go on to the saved files.
 */
async function browserAttempt(
  url: string,
  htmlDir: string | undefined,
): Promise<CouncilPageResult | null> {
  try {
    const page = await fetchViaBrowser(url);
    if (page) return { ok: true, via: "browser", page };
  } catch (err) {
    if (!htmlDir)
      return {
        ok: false,
        message: `Browser fetch failed: ${err instanceof Error ? err.message : err}`,
      };
  }
  return null;
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end--;
  return value.slice(0, end);
}

/** Read a previously saved copy of the page from `htmlDir`, or null if none exists. */
function readSavedPage(url: string, htmlDir: string): FetchSuccess | null {
  const slug =
    stripTrailingSlashes(new URL(url).pathname)
      .split("/approved-law-schools/")[1]
      ?.replaceAll("/", "_") || "index";
  const file = path.join(htmlDir, `${slug}.html`);
  if (!fs.existsSync(file)) return null;
  const stat = fs.statSync(file);
  return {
    ok: true,
    url,
    finalUrl: url,
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: fs.readFileSync(file),
    retrievedAt: stat.mtime,
  };
}

/**
 * The ABA site sits behind a Cloudflare managed challenge that blocks plain HTTP clients.
 * Strategy: (1) plain HTTP; (2) a real Chrome instance via Playwright, which completes the
 * challenge like a normal visitor; (3) previously saved HTML files (`--council-html-dir`).
 * If all fail the caller records an error and keeps existing accreditation data unchanged.
 */
export async function fetchCouncilPage(
  url: string,
  opts: { htmlDir?: string; allowBrowser?: boolean } = {},
): Promise<CouncilPageResult> {
  const direct = await politeFetch(url, { accept: /html/i, retries: 1, respectRobots: true });
  if (direct.ok && !/Just a moment|cf_chl_opt/i.test(direct.body.toString("utf8").slice(0, 5000))) {
    return { ok: true, page: direct, via: "http" };
  }

  if (opts.allowBrowser !== false) {
    const viaBrowser = await browserAttempt(url, opts.htmlDir);
    if (viaBrowser) return viaBrowser;
  }

  if (opts.htmlDir) {
    const page = readSavedPage(url, opts.htmlDir);
    if (page) return { ok: true, via: "file", page };
  }
  return { ok: false, message: direct.ok ? "Blocked by bot challenge" : direct.message };
}
