import { expect, test } from "@playwright/test";
import { SCHOOL, backdateFormStart } from "./helpers";

test("mobile navigation opens, links work and closes on navigation", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.click();
  await page
    .getByRole("navigation", { name: "Mobile" })
    .getByRole("link", { name: "Find law schools", exact: true })
    .click();
  await expect(page).toHaveURL(/\/schools/);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
});

test("directory uses cards (no horizontal page overflow) on phones", async ({ page }) => {
  await page.goto("/schools");
  await expect(page.locator("ul li a.font-serif").first()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("new pages fit a phone without sideways scrolling", async ({ page }) => {
  for (const url of [
    "/",
    "/areas-of-law",
    "/areas-of-law/immigration-law",
    "/degrees",
    "/undergraduate-majors",
    `/schools/${SCHOOL}?tab=programs`,
    `/schools/${SCHOOL}?tab=areas`,
    `/schools/${SCHOOL}?tab=admissions`,
    `/schools/${SCHOOL}?tab=costs`,
    "/report",
    "/costs-and-outcomes",
    "/lsat-guide",
    "/careers",
    "/careers/administrative-law-judge",
    "/careers/compare?c=administrative-law-judge,accredited-immigration-representative",
    "/experience",
    "/bar-admission",
    "/bar-admission/CA",
  ]) {
    await page.goto(url);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, url).toBeLessThanOrEqual(1);
  }
});

test("school page and filters are usable on phones", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await page.goto("/schools");
  await page.getByText("Filters", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Apply filters" }).first()).toBeVisible();
});

test("a student can file an issue report on a phone", async ({ page }) => {
  // Skipped against a deployed site (E2E_BASE_URL) so no real report is filed there.
  test.skip(!!process.env.E2E_BASE_URL, "does not file real reports on a deployed site");
  await page.goto(`/schools/${SCHOOL}?tab=bar`);
  await page.getByRole("link", { name: "Report an issue with this section" }).click();
  await expect(page).toHaveURL(/\/report\?/);
  await page.locator("#category").selectOption("outdated_deadline");
  await page.locator("#description").fill("Mobile E2E: checking the report form works on a phone.");
  await backdateFormStart(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("status")).toContainText(/was received/);
});
