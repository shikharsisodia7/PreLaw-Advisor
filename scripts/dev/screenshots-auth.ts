/**
 * Capture signed-in workspace and admin pages for visual QA, against a LOCAL server only.
 *   npx tsx scripts/dev/screenshots-auth.ts [baseUrl] [outDir]
 * Signs up a throwaway account, fills a little data, grants it the admin role in the local
 * database, and captures each page at phone and desktop width. Output goes to .data/.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { launchBrowser } from "@/ingest/browser";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? ".data/shots-auth";
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base))
  throw new Error("This script creates an account and an admin. Run it against localhost only.");

const SCHOOL = "santa-clara-university-law-school";
const WORKSPACE = [
  "profile",
  "dashboard",
  "saved",
  "applications",
  "essays",
  "recommenders",
  "deadlines",
  "documents",
  "costs",
  "advisor",
  "settings",
];
const ADMIN = [
  "",
  "changes",
  "health",
  `health/${SCHOOL}`,
  "crawl",
  "runs",
  "sources",
  "overrides",
  "audit",
];

async function main() {
  fs.mkdirSync(out, { recursive: true }); // NOSONAR: local CLI; the path is the operator's own argument
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));

  const email = `shots-${Date.now()}@example.test`;
  await page.goto(`${base}/sign-up`);
  await page.locator("#name").fill("Jordan Rivera");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Correct-Horse-9-Battery");
  await page.locator("#confirm").fill("Correct-Horse-9-Battery");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/profile/);

  await page.getByLabel("LSAT", { exact: true }).fill("164");
  await page.getByRole("button", { name: "Add score" }).click();
  await page.getByText("Score added.").waitFor();
  await page.getByLabel("Self-reported GPA").fill("3.72");
  await page.getByRole("checkbox", { name: "Immigration Law", exact: true }).check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Profile saved.").waitFor();
  await page.goto(`${base}/schools/${SCHOOL}`);
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await page.goto(`${base}/schools/${SCHOOL}?tab=application`);
  await page.getByRole("button", { name: "Add to my applications" }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]{36}/);
  const appPath = new URL(page.url()).pathname;

  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["tsx", "scripts/admin/grant-role.ts", email],
    { stdio: "pipe", shell: process.platform === "win32" },
  );

  const pages: [string, string][] = [
    ...WORKSPACE.map((p) => [p, `/${p}`] as [string, string]),
    ["application", appPath],
    ["school-my-application", `/schools/${SCHOOL}?tab=application`],
    ...ADMIN.map(
      (p) => [`admin-${p.replace(/\W+/g, "-") || "home"}`, `/admin/${p}`] as [string, string],
    ),
  ];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, url] of pages) {
      const res = await page.goto(base + url, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      if ((res?.status() ?? 0) >= 400) problems.push(`[${width}] ${name}: HTTP ${res?.status()}`);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (overflow > 1) problems.push(`[${width}] ${name}: horizontal overflow ${overflow}px`);
      const gap = await page.evaluate(() => {
        const f = document.querySelector("footer");
        return f
          ? Math.round(
              document.documentElement.scrollHeight -
                (f.getBoundingClientRect().bottom + window.scrollY),
            )
          : 0;
      });
      if (gap > 4) problems.push(`[${width}] ${name}: ${gap}px of empty space below the footer`);
      await page.screenshot({ path: path.join(out, `${name}-${width}.png`), fullPage: true });
    }
  }
  await browser.close();
  console.info(problems.length ? problems.join("\n") : "No overflow, HTTP or page errors.");
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
