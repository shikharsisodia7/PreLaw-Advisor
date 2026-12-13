import { expect, test } from "@playwright/test";
import { SCHOOL, SCHOOL_2 } from "./helpers";

test("home page shows live dataset counts and the independence disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("ABA-approved schools")).toBeVisible();
  await expect(page.getByText(/^\d{3}$/).first()).toBeVisible();
  await expect(
    page
      .getByRole("contentinfo")
      .getByText(/not affiliated with, endorsed by, or sponsored by Santa Clara University/),
  ).toBeVisible();
});

test("natural-language search becomes inspectable filters", async ({ page }) => {
  await page.goto("/schools?q=California%20part-time%20law%20schools");
  await expect(page.getByText("We read your search as these filters:")).toBeVisible();
  await expect(page.getByText("ABA-approved part-time program", { exact: true })).toBeVisible();
  const heading = page.getByRole("heading", { name: /\d+ schools?/ });
  await expect(heading).toBeVisible();
  const n = Number((await heading.textContent())!.match(/\d+/)![0]);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(30);
});

test("directory filters and sorting use URL state", async ({ page }) => {
  await page.goto("/schools?lsatMin=170&sort=lsat_desc");
  const rows = page.locator("table tbody tr");
  await expect(rows.first()).toBeVisible();
  const first = await rows.first().locator("th a").textContent();
  expect(first).toBeTruthy();
  await page.goto("/schools?state=CA&type=public");
  await expect(page.getByRole("link", { name: /University of California/ }).first()).toBeVisible();
  await page.goto("/schools?lsatMin=179&lsatMax=150");
  await expect(page.getByText("No schools match these filters")).toBeVisible();
});

test("school page shows sourced statistics across every tab", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}`);
  await expect(page.getByRole("heading", { level: 1, name: /Santa Clara/ })).toBeVisible();
  await expect(page.getByRole("term").filter({ hasText: "Median LSAT" }).first()).toBeVisible();
  for (const tab of [
    "Admissions",
    "Application Requirements",
    "Costs & Aid",
    "Outcomes",
    "Bar Passage",
    "Programs",
    "Areas of Law",
    "My Application",
    "Sources",
  ]) {
    const link = page
      .getByRole("navigation", { name: "School sections" })
      .getByRole("link", { name: tab, exact: true });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.locator("main")).not.toContainText("Application error");
  }
  await page.goto(`/schools/${SCHOOL}?tab=admissions`);
  const source = page.locator("details summary", { hasText: "Source" }).first();
  await source.click();
  await expect(page.getByText("American Bar Association").first()).toBeVisible();
  await expect(
    page.getByText(/not an admissions prediction|descriptive statistics/).first(),
  ).toBeVisible();
  await page.goto(`/schools/${SCHOOL}?tab=outcomes`);
  await expect(page.getByText("Employed – Bar admission required/anticipated")).toBeVisible();
  await page.goto(`/schools/${SCHOOL}?tab=bar`);
  await expect(page.getByText("Ultimate pass rate")).toBeVisible();
});

test("historical years are selectable and labelled", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}?tab=admissions&year=2019`);
  await expect(page.getByText("Historical year")).toBeVisible();
  await expect(page.getByRole("heading", { name: /fall 2019/i })).toBeVisible();
});

test("comparison shows schools side by side without a winner", async ({ page }) => {
  await page.goto(`/compare?schools=${SCHOOL},${SCHOOL_2}`);
  await expect(page.getByRole("table")).toContainText("LSAT 25 / 50 / 75");
  await expect(page.getByRole("columnheader", { name: /Santa Clara/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Berkeley/ })).toBeVisible();
  await page.getByRole("link", { name: "Hide Employment" }).click();
  await expect(page.getByRole("table")).not.toContainText("FT/LT J.D.-advantage jobs");
  await expect(page.locator("main")).not.toContainText(/best school|ranked #|top pick/i);
});

test("home page leads to the four starting points", async ({ page }) => {
  await page.goto("/");
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: "Explore law schools" })).toBeVisible();
  // One unified journey panel with four stages.
  await expect(main.getByRole("heading", { level: 3, name: /^Stage [1-4]:/ })).toHaveCount(4);
  await main.getByRole("link", { name: /All \d+ areas of law/ }).click();
  await expect(page).toHaveURL(/\/areas-of-law$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/law majors?\b/i);
});

test("primary navigation follows the applicant journey", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Find law schools" })).toBeVisible();
  for (const group of [
    "About",
    "Explore law",
    "Prepare for law school",
    "Apply to law school",
    "Pay for law school",
  ])
    await expect(nav.getByRole("button", { name: group })).toBeVisible();
  const explore = nav.getByRole("button", { name: "Explore law" });
  await explore.click();
  await expect(explore).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(explore).toHaveAttribute("aria-expanded", "false");
  await expect(explore).toBeFocused();
  await explore.click();
  await nav.getByRole("link", { name: /Areas of law/i }).click();
  await expect(page).toHaveURL(/\/areas-of-law/);
});

test("areas of law are described and never ranked", async ({ page }) => {
  await page.goto("/areas-of-law");
  await page.getByRole("link", { name: "Immigration Law" }).first().click();
  await expect(page).toHaveURL(/\/areas-of-law\/immigration-law/);
  await expect(page.getByRole("heading", { level: 1, name: "Immigration Law" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Schools with verified programs/ })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/\b(best|top|ranked|#1)\b schools?/i);
});

test("a school appears under an area only with a named program as evidence", async ({ page }) => {
  await page.goto("/schools?area=immigration-law");
  const heading = page.getByRole("heading", { name: /\d+ schools?/ });
  await expect(heading).toBeVisible();
  const n = Number((await heading.textContent())!.match(/\d+/)![0]);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(198);
  const results = page.getByRole("table");
  await expect(results.getByText("Why this school matches").first()).toBeVisible();
  await expect(results.getByText(/Immigra|Asylum|Refugee/).first()).toBeVisible();
});

test("old area addresses redirect and unknown areas are not found", async ({ page }) => {
  await page.goto("/fields-of-law");
  await expect(page).toHaveURL(/\/areas-of-law$/);
  const res = await page.goto("/areas-of-law/not-a-real-area");
  expect(res?.status()).toBe(404);
});

test("degree types state what ABA approval covers", async ({ page }) => {
  await page.goto("/degrees");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/does not approve or accredit/).first()).toBeVisible();
});

test("undergraduate majors can be searched and are not treated as predictors", async ({
  page,
  request,
}) => {
  await page.goto("/undergraduate-majors");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).toContainText(/every major|any major/i);
  const res = await request.get("/api/majors?q=poli%20sci");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { results: { code: string; title: string }[] };
  expect(body.results.map((r) => r.code)).toContain("45.1001");
});

test("unknown school returns the not-found page", async ({ page }) => {
  const res = await page.goto("/schools/definitely-not-a-school");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("We couldn’t find that page")).toBeVisible();
});

test("security headers are present", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-powered-by"]).toBeUndefined();
});

test("a career page lists its own professional organizations, alphabetically and dated", async ({
  page,
}) => {
  await page.goto("/careers/immigration-attorney");
  const panel = page.locator("#organizations");
  await expect(panel.getByRole("heading", { name: "Professional organizations" })).toBeVisible();
  const aila = panel.getByRole("link", { name: /American Immigration Lawyers Association/ });
  await expect(aila).toHaveAttribute("href", "https://www.aila.org/");
  await expect(aila).toHaveAttribute("rel", /noopener/);
  await expect(panel.getByRole("columnheader", { name: "Site read on" })).toBeAttached();
  await expect(
    panel.getByText("Listed alphabetically, not ranked.", { exact: false }),
  ).toBeVisible();
  const names = await panel.locator("tbody tr td:first-child").allTextContents();
  expect(names.length).toBeGreaterThan(0);
  expect([...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))).toEqual(
    names,
  );

  // A career with no organizations of its own keeps the general Resource Library list.
  await page.goto("/careers/antitrust-attorney");
  await expect(
    page.locator("#organizations").getByText(/serve law students and lawyers generally/),
  ).toBeVisible();
});
