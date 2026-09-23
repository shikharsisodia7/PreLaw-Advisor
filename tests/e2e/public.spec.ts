import { expect, test } from "@playwright/test";
import { SCHOOL, SCHOOL_2 } from "./helpers";

test("home page shows live dataset counts and the independence disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("ABA-approved J.D. schools")).toBeVisible();
  await expect(
    page.getByText(/not affiliated with, endorsed by, or sponsored by Santa Clara University/),
  ).toBeVisible();
});

test("natural-language search becomes inspectable filters", async ({ page }) => {
  await page.goto("/schools?q=California%20part-time%20law%20schools");
  await expect(page.getByText("We read your search as these filters:")).toBeVisible();
  await expect(page.getByText("ABA-approved part-time program").first()).toBeVisible();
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
  await expect(page.getByText("Median LSAT")).toBeVisible();
  for (const tab of [
    "Admissions",
    "Requirements",
    "Costs & Aid",
    "Outcomes",
    "Bar Passage",
    "Programs",
    "Application",
    "Sources",
  ]) {
    await page
      .getByRole("navigation", { name: "School sections" })
      .getByRole("link", { name: tab, exact: true })
      .click();
    await expect(page.getByRole("link", { name: tab, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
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
