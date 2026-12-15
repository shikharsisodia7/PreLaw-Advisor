import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SCHOOL, SCHOOL_2, signInShared, signUp } from "./helpers";

/**
 * Automated accessibility checks (WCAG 2.1 A and AA rules) on every kind of page. Automated
 * rules find a subset of problems: contrast, names, roles, labels, landmarks and structure.
 */
async function audit(page: Page, url: string) {
  await page.goto(url);
  await check(page, url);
}

/** The page as it is now, for content that appears only after an interaction. */
async function check(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n` +
      v.nodes
        .slice(0, 4)
        .map((n) => `    ${n.target.join(" ")} — ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`)
        .join("\n"),
  );
  expect(found, `${label}\n${found.join("\n")}`).toEqual([]);
}

/** `audit`, and fail if the page redirected (a missing role would otherwise check sign-in). */
async function auditAt(page: Page, url: string) {
  await audit(page, url);
  expect(new URL(page.url()).pathname, `${url} redirected`).toBe(url.split("?")[0]);
}

const PUBLIC = [
  "/",
  "/schools",
  "/schools?area=immigration-law",
  "/report",
  "/schools?area=intellectual-property&programKind=clinic",
  "/schools?tuitionMax=60000&acceptsTest=gre&rolling=1",
  `/schools/${SCHOOL}`,
  `/schools/${SCHOOL}?tab=admissions`,
  `/schools/${SCHOOL}?tab=requirements`,
  `/schools/${SCHOOL}?tab=costs`,
  `/schools/${SCHOOL}?tab=outcomes`,
  `/schools/${SCHOOL}?tab=bar`,
  `/schools/${SCHOOL}?tab=programs`,
  `/schools/${SCHOOL}?tab=areas`,
  `/schools/${SCHOOL}?tab=sources`,
  "/world",
  "/world?q=kenya",
  "/world/kenya",
  "/areas-of-law",
  "/areas-of-law/immigration-law",
  "/degrees",
  "/undergraduate-majors",
  "/planner",
  "/costs-and-outcomes",
  "/admissions-guide",
  `/compare?schools=${SCHOOL},${SCHOOL_2}`,
  "/methodology",
  "/about",
  "/privacy",
  "/terms",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/definitely-not-a-page",
  "/lsat-guide",
  "/careers",
  "/careers?requiresJd=no",
  "/careers/administrative-law-judge",
  "/careers/compare?c=administrative-law-judge,accredited-immigration-representative",
  "/careers/pathways",
  "/experience",
  "/bar-admission",
  "/bar-admission/CA",
  "/scholarships",
  "/resources",
  "/for-advisors",
  "/for-institutions",
];

for (const url of PUBLIC) {
  test(`accessible: ${url}`, async ({ page }) => {
    await audit(page, url);
  });
}

test("accessible in dark mode", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("pla-theme", "dark"));
  await page.emulateMedia({ colorScheme: "dark" });
  for (const url of ["/", "/schools", `/schools/${SCHOOL}`, "/areas-of-law/immigration-law"])
    await audit(page, url);
});

test("accessible: signed-in workspace", async ({ page }) => {
  test.setTimeout(180_000);
  await signInShared(page, "a11y");
  for (const url of [
    "/profile",
    "/dashboard",
    "/saved",
    "/applications",
    "/essays",
    "/recommenders",
    "/deadlines",
    "/documents",
    "/costs",
    "/advisor",
    "/settings",
    `/schools/${SCHOOL}?tab=application`,
    "/lsat",
    "/lsat/scores",
    "/lsat/analytics",
    "/lsat/journal",
    "/lsat/study",
    "/lsat/target",
    "/lsat/schools",
    "/lsat/gre",
    "/lsat/report",
    "/saved-opportunities",
    "/experience/suggest",
    "/finances",
    "/finances/new",
    "/bar-planning",
    "/interviews",
    "/advising",
    "/advising/sharing",
    "/advising/appointments",
    "/advising/events",
    "/advising/resources",
    "/activities",
    "/activities/resume",
    "/notifications",
    "/saved-scholarships",
    "/saved-resources",
    "/finances/compare",
  ])
    await audit(page, url);
});

/** The first link under `main` whose path starts with `prefix`, or null when the page has none. */
async function firstLink(page: Page, url: string, prefix: string) {
  await page.goto(url);
  const link = page.locator(`main a[href^="${prefix}"]`).first();
  if (!(await link.count())) return null;
  return new URL((await link.getAttribute("href"))!, page.url()).pathname;
}

// Seed scholarships load as pending review, so a fresh database lists none.
test("accessible: a scholarship record", async ({ page }) => {
  const url = await firstLink(page, "/scholarships", "/scholarships/");
  test.skip(!url, "No listed scholarships in this database.");
  await audit(page, url!);
});

// The question bank is published by `npm run data:interview-questions`.
test("accessible: an interview question", async ({ page }) => {
  await signInShared(page, "a11y");
  const url = await firstLink(page, "/interviews", "/interviews/q/");
  test.skip(!url, "The interview question bank is not published in this database.");
  await audit(page, url!);
});

/**
 * The admin console in light mode (dark mode is in admin-pilot.spec.ts), then the advisor portal.
 * One new account covers both: it is granted admin on the command line, then grants itself an
 * advisor role in the console, as advising.spec.ts does. The shared student connects to it so the
 * student record pages have something to show. Grants roles directly in the database, so it runs
 * locally only.
 */
test("accessible: admin console and advisor portal", async ({ page, browser }) => {
  test.skip(!!process.env.E2E_BASE_URL, "grants roles directly in the database");
  test.setTimeout(300_000);
  const email = await signUp(page, "a11y-admin");
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["tsx", "scripts/admin/grant-role.ts", email],
    { stdio: "pipe", shell: process.platform === "win32" },
  );
  for (const url of [
    "/admin",
    "/admin/changes",
    "/admin/revisions",
    "/admin/overrides",
    "/admin/scholarships",
    "/admin/resources",
    "/admin/opportunities",
    "/admin/opportunity-sources",
    "/admin/advisors",
    "/admin/users",
    "/admin/jobs",
    "/admin/runs",
    "/admin/health",
    `/admin/health/${SCHOOL}`,
    "/admin/sources",
    "/admin/crawl",
    "/admin/unresolved",
    "/admin/problems",
    "/admin/issues",
    "/admin/audit",
  ])
    await auditAt(page, url);
  // A record of each kind the console lists, when this database has one.
  for (const [list, prefix] of [
    ["/admin/scholarships", "/admin/scholarships/"],
    ["/admin/opportunities", "/admin/opportunities/"],
    ["/admin/opportunity-sources", "/admin/opportunity-sources/"],
    ["/admin/issues", "/admin/issues/"],
    ["/admin/sources", "/admin/sources/"],
  ] as const) {
    const url = await firstLink(page, list, prefix);
    if (url) await auditAt(page, url);
  }
  // The latest run's summary and parameters, which open on request.
  await page.goto("/admin/runs");
  const summary = page.getByText("Summary & parameters");
  if (await summary.count()) {
    await summary.click();
    await check(page, "/admin/runs (summary open)");
  }

  // The same account becomes an advisor, and the shared student connects with its invite code.
  await page.goto("/admin/advisors");
  await page.locator("#g-email").fill(email);
  await page.locator("#g-role").selectOption("peer_advisor");
  await page.locator("#g-name").fill("E2E A11y Advisor");
  await page.getByRole("button", { name: "Grant role" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/advisor-portal/profile");
  const code = (await page.locator('[aria-label^="Invite code"]').textContent())!.trim();
  const ctx = await browser.newContext();
  const student = await ctx.newPage();
  await signInShared(student, "a11y-advisee");
  await student.goto("/advising");
  await student.locator("#code").fill(code);
  await student.getByRole("button", { name: "Send request" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  await ctx.close();
  // The pending request is on the portal home before it is accepted.
  await auditAt(page, "/advisor-portal");
  await page.getByRole("button", { name: "Accept" }).first().click();
  await expect(page.getByRole("status")).toBeVisible();

  for (const url of [
    "/advisor-portal",
    "/advisor-portal/students",
    "/advisor-portal/invitations",
    "/advisor-portal/appointments",
    "/advisor-portal/events",
    "/advisor-portal/resources",
    "/advisor-portal/reports",
    "/advisor-portal/profile",
  ])
    await auditAt(page, url);
  const record = await firstLink(page, "/advisor-portal/students", "/advisor-portal/students/");
  expect(record, "the connected student is listed").not.toBeNull();
  for (const url of [record!, `${record}/readiness`, `${record}/print`]) await auditAt(page, url);

  // A draft event, so its management page has a record to show.
  await page.goto("/advisor-portal/events");
  await page.locator("#e-new-title").fill("E2E a11y workshop");
  const start = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await page.locator("#e-new-start").fill(`${start}T18:00`);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/advisor-portal\/events\/[^/?]+\?ok=/);
  // With the "Draft saved" message, as the advisor first sees it.
  const event = new URL(page.url());
  await audit(page, event.pathname + event.search);
});
