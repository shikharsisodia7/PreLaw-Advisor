/**
 * Quick visual QA against a LOCAL server: signs in (or signs up) one throwaway local account and
 * captures the given paths at the given widths.
 *   npx tsx scripts/dev/shoot.ts <baseUrl> <outDir> <width,width> <path> [path...]
 * Use "public:" before a path to capture it signed out. Set SHOOT_EMAIL and SHOOT_PASSWORD to a
 * throwaway account for your local database (it is created on first use).
 */
import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { launchBrowser } from "@/ingest/browser";

const [base = "http://localhost:3120", out = ".data/shoot", widthsArg = "1440", ...paths] =
  process.argv.slice(2);
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)) throw new Error("localhost only");
if (!process.env.SHOOT_EMAIL || !process.env.SHOOT_PASSWORD)
  throw new Error("Set SHOOT_EMAIL and SHOOT_PASSWORD to a throwaway local account");
if (!process.env.SHOOT_EMAIL || !process.env.SHOOT_PASSWORD)
  throw new Error("Set SHOOT_EMAIL and SHOOT_PASSWORD to a throwaway local account");
// A local test account you created in your own dev database (never a real account).
const EMAIL = process.env.SHOOT_EMAIL ?? "";
const PASSWORD = process.env.SHOOT_PASSWORD ?? "";

/** Sign in with the throwaway account, creating it on first use. */
async function signIn(page: Page) {
  await page.goto(`${base}/sign-in`);
  await page.locator("#email").fill(EMAIL);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  try {
    await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"), { timeout: 8000 });
  } catch {
    await page.goto(`${base}/sign-up`);
    await page.locator("#name").fill("Jordan Rivera");
    await page.locator("#email").fill(EMAIL);
    await page.locator("#password").fill(PASSWORD);
    await page.locator("#confirm").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/profile|\/dashboard/);
  }
}

/** Capture one path at one width and print its status and any horizontal overflow. */
async function shootPath(pg: Page, p: string, w: number) {
  await pg.setViewportSize({ width: w, height: 900 });
  const res = await pg.goto(base + p, { waitUntil: "load" });
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(250);
  const overflow = await pg.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  const name = `${p.replace(/^\//, "").replace(/[^\w-]+/g, "_") || "home"}-${w}.png`;
  await pg.screenshot({ path: path.join(out, name), fullPage: true });
  const overflowNote = overflow > 1 ? ` OVERFLOW ${overflow}px` : "";
  console.info(`${res?.status()} ${name}${overflowNote}`);
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser();
  const anon = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: process.env.SHOOT_DARK ? "dark" : "light",
  });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: process.env.SHOOT_DARK ? "dark" : "light",
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  if (paths.some((p) => !p.startsWith("public:"))) await signIn(page);
  const anonPage = await anon.newPage();
  for (const w of widthsArg.split(",").map(Number)) {
    for (const raw of paths) {
      const pub = raw.startsWith("public:");
      const p = pub ? raw.slice(7) : raw;
      const pg = pub ? anonPage : page;
      await shootPath(pg, p, w);
    }
  }
  if (errors.length) console.info("page errors:\n" + errors.join("\n"));
  await browser.close();
}
try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
