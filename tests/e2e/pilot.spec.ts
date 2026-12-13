import { expect, test } from "@playwright/test";
import { SCHOOL, SCHOOL_2, backdateFormStart } from "./helpers";

/**
 * Student workflows for the controlled pilot: find a school, filter by area of law and program
 * type, compare, read ABA statistics, find clinics, review deadlines and report a problem.
 * Safe to run against production except the report submission, which is skipped there.
 */

test("find a law school by name from the directory", async ({ page }) => {
  await page.goto("/schools?q=Santa%20Clara");
  const link = page.getByRole("link", { name: /Santa Clara University/ }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/schools/${SCHOOL}`));
  await expect(page.getByRole("heading", { level: 1, name: /Santa Clara/ })).toBeVisible();
});

test("filter schools by area of law and program type, then by tuition", async ({ page }) => {
  await page.goto("/schools?area=intellectual-property&programKind=clinic");
  const heading = page.getByRole("heading", { name: /\d+ schools?/ });
  await expect(heading).toBeVisible();
  const ipClinics = Number((await heading.textContent())!.match(/\d+/)![0]);
  expect(ipClinics).toBeGreaterThan(0);
  await expect(page.getByText(/Area: Intellectual Property/i)).toBeVisible();

  // Any IP program is a superset of IP clinics.
  await page.goto("/schools?area=intellectual-property");
  const any = Number(
    (await page.getByRole("heading", { name: /\d+ schools?/ }).textContent())!.match(/\d+/)![0],
  );
  expect(any).toBeGreaterThanOrEqual(ipClinics);

  // Combining with a published-figure filter narrows further and never errors.
  await page.goto("/schools?area=intellectual-property&tuitionMax=40000&state=CA");
  await expect(
    page.getByRole("heading", { name: /\d+ schools?|No schools/ }).first(),
  ).toBeVisible();
});

test("acceptance-rate and joint-degree filters apply from the URL", async ({ page }) => {
  await page.goto("/schools?acceptanceMax=20&sort=acceptance_asc");
  await expect(page.getByText(/Acceptance % ≤ 20/)).toBeVisible();
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  await page.goto("/schools?pairing=J.D.%2FM.B.A.");
  await expect(page.getByText(/Joint degree: J\.D\.\/M\.B\.A\./).first()).toBeVisible();
});

test("compare two schools including programs and areas of law", async ({ page }) => {
  await page.goto(`/compare?schools=${SCHOOL},${SCHOOL_2}`);
  await expect(page.getByText("Admissions statistics").first()).toBeVisible();
  await expect(page.getByText("Programs & areas of law").first()).toBeVisible();
  await expect(page.getByText("Clinics (verified)").first()).toBeVisible();
  // The page explains that it does not pick a winner; nothing may claim one.
  await expect(page.getByText(/\b(is the|the) (winner|best school)\b/i)).toHaveCount(0);
});

test("view ABA statistics with their source and the new demographics table", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}?tab=admissions`);
  await expect(page.getByRole("main").getByText(/LSAT/).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /J\.D\. students by race, ethnicity and gender/ }),
  ).toBeVisible();
  await expect(page.getByRole("table", { name: /race, ethnicity and gender/ })).toBeVisible();
  await expect(page.getByRole("main").getByText(/ABA/).first()).toBeVisible();
});

test("find clinics on a school's programs tab, each with a report link", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}?tab=programs`);
  await expect(page.getByText(/Clinic/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /School page/ }).first()).toBeVisible();
  const report = page.getByRole("link", { name: /^Report a problem with / }).first();
  await expect(report).toHaveAttribute("href", /\/report\?school=.*section=programs/);
});

test("review application deadlines with a cycle label or an explained absence", async ({
  page,
}) => {
  await page.goto(`/schools/${SCHOOL}?tab=requirements`);
  await expect(page.getByText(/Current cycle \(\d{4}-\d{4}\)/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deadlines" })).toBeVisible();
});

test("every school section offers a prefilled issue report", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}?tab=costs`);
  const link = page.getByRole("link", { name: "Report an issue with this section" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", /school=santa-clara.*section=costs/);
  await expect(
    page.getByRole("heading", { name: "Outside scholarships and aid resources" }),
  ).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Report an issue" }),
  ).toBeVisible();
});

test("submit an issue report without an account", async ({ page }) => {
  // Skipped against a deployed site (E2E_BASE_URL) so no real report is filed there.
  test.skip(!!process.env.E2E_BASE_URL, "does not file real reports on a deployed site");
  await page.goto(`/report?school=${SCHOOL}&section=admissions&field=Median%20LSAT`);
  await expect(page.locator("#school")).toHaveValue(SCHOOL);
  await page.locator("#category").selectOption("incorrect_statistic");
  await page
    .locator("#description")
    .fill("E2E test report: the median LSAT shown does not match the school's 509 PDF.");
  // The form refuses submissions made faster than a person could type.
  await backdateFormStart(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("status")).toContainText(/Your report \(#\d+\) was received/);
});

test("the report form rejects a script link as the source", async ({ page }) => {
  // Skipped against a deployed site (E2E_BASE_URL) so no real report is filed there.
  test.skip(!!process.env.E2E_BASE_URL, "does not file real reports on a deployed site");
  await page.goto("/report");
  await page.locator("#category").selectOption("broken_source_link");
  await page.locator("#description").fill("The source link on the bar tab is broken.");
  await page.locator("#sourceUrl").evaluate((el) => el.setAttribute("type", "text"));
  await page.locator("#sourceUrl").fill("javascript:alert(1)");
  await backdateFormStart(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /http/ })).toBeVisible();
});

test("admin issue queue is not reachable without the admin role", async ({ page }) => {
  const res = await page.goto("/admin/issues");
  expect(page.url()).toMatch(/sign-in|admin/);
  if (!/sign-in/.test(page.url())) expect(res?.status()).toBe(404);
  const api = await page.request.get("/api/admin/coverage?format=csv");
  expect(api.status()).toBe(404);
});
