import { expect, test } from "@playwright/test";

test("world directory lists countries and searches by place", async ({ page }) => {
  await page.goto("/world");
  await expect(page.getByRole("heading", { level: 1, name: /around the world/i })).toBeVisible();
  await expect(page.getByText("Law schools listed")).toBeVisible();
  await page.getByLabel("Search by school, city or country").fill("Kenya");
  await page.getByRole("main").getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=Kenya/);
  await expect(page.getByRole("heading", { name: /results for/i })).toBeVisible();
});

test("a country page links to a school page that states its sources", async ({ page }) => {
  await page.goto("/world/kenya");
  await expect(page.getByRole("heading", { level: 1, name: "Kenya" })).toBeVisible();
  await page.locator("main ul a").first().click();
  await expect(
    page.getByRole("heading", { name: "What this school says about applying" }),
  ).toBeVisible();
  await expect(page.getByText(/Wikidata Q\d+/)).toBeVisible();
  // Nothing is filled in for a school whose page has not been read.
  await expect(page.getByText("Being listed says nothing about accreditation")).toBeVisible();
});

test("unknown country and school identifiers return 404", async ({ page }) => {
  expect((await page.goto("/world/not-a-country"))?.status()).toBe(404);
  expect((await page.goto("/world/school/Q0"))?.status()).toBe(404);
  expect((await page.goto("/world/school/not-an-id"))?.status()).toBe(404);
});
