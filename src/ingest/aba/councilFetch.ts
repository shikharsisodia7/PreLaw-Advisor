import fs from "node:fs";
import path from "node:path";
import { politeFetch, type FetchSuccess, USER_AGENT } from "../http";

/**
 * The ABA site sits behind a Cloudflare managed challenge that blocks plain HTTP clients.
 * Strategy: (1) plain HTTP; (2) a real Chrome instance via Playwright, which completes the
 * challenge like a normal visitor; (3) previously saved HTML files (`--council-html-dir`).
 * If all fail the caller records an error and keeps existing accreditation data unchanged.
 */
export async function fetchCouncilPage(
  url: string,
  opts: { htmlDir?: string; allowBrowser?: boolean } = {},
): Promise<
  | { ok: true; page: FetchSuccess; via: "http" | "browser" | "file" }
  | { ok: false; message: string }
> {
  const direct = await politeFetch(url, { accept: /html/i, retries: 1, respectRobots: true });
  if (direct.ok && !/Just a moment|cf_chl_opt/i.test(direct.body.toString("utf8").slice(0, 5000))) {
    return { ok: true, page: direct, via: "http" };
  }

  if (opts.allowBrowser !== false) {
    try {
      const { chromium } = await import("@playwright/test");
      const headless = process.env.CRAWLER_BROWSER_HEADLESS === "1";
      const browser = await chromium.launch({
        channel: process.env.CRAWLER_BROWSER_CHANNEL ?? "chrome",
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
        if (!/just a moment/i.test(await page.title())) {
          return {
            ok: true,
            via: "browser",
            page: {
              ok: true,
              url,
              finalUrl: page.url(),
              status: 200,
              contentType: "text/html; charset=utf-8",
              body: Buffer.from(html, "utf8"),
              retrievedAt: new Date(),
            },
          };
        }
      } finally {
        await browser.close();
      }
    } catch (err) {
      if (!opts.htmlDir)
        return {
          ok: false,
          message: `Browser fetch failed: ${err instanceof Error ? err.message : err}`,
        };
    }
  }

  if (opts.htmlDir) {
    const slug =
      new URL(url).pathname
        .replace(/\/+$/, "")
        .split("/approved-law-schools/")[1]
        ?.replace(/\//g, "_") || "index";
    const file = path.join(opts.htmlDir, `${slug}.html`);
    if (fs.existsSync(file)) {
      const stat = fs.statSync(file);
      return {
        ok: true,
        via: "file",
        page: {
          ok: true,
          url,
          finalUrl: url,
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: fs.readFileSync(file),
          retrievedAt: stat.mtime,
        },
      };
    }
  }
  return { ok: false, message: direct.ok ? "Blocked by bot challenge" : direct.message };
}
