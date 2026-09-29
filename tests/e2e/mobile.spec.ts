import { expect, test } from "@playwright/test";
import { SCHOOL } from "./helpers";

test("mobile navigation opens, links work and closes on navigation", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.click();
  await page
    .getByRole("navigation", { name: "Mobile" })
    .getByRole("link", { name: "Law Schools", exact: true })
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
