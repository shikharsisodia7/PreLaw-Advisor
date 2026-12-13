import { expect, test } from "@playwright/test";
import { signInShared } from "./helpers";

/*
 * Resource Library: search, filter (including the hyphenated topic links the navigation uses),
 * and a signed-in student's bookmark round trip. Needs `npm run data:resources` on the database.
 */

test("search and filter the Resource Library", async ({ page }) => {
  await page.goto("/resources");
  await expect(page.getByRole("heading", { level: 1, name: "Resource Library" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Bar admission" })).toBeVisible();

  await page.getByLabel("Search the library").fill("MPRE");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=MPRE/);
  await expect(page.getByRole("heading", { name: /resources? match/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^MPRE Registration.*opens/ })).toBeVisible();

  await page.goto("/resources?category=fee-waivers");
  await expect(
    page.getByRole("heading", { name: /Application fee waivers: \d+ resource/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /^LSAC Fee Waivers.*opens/ })).toBeVisible();

  await page.goto("/resources?audience=advisors");
  await expect(
    page.getByRole("link", { name: /^Pre-Law Advisors National Council.*opens/ }),
  ).toBeVisible();
  await page.getByLabel("Organization type").selectOption("court");
  await expect(page).toHaveURL(/org=court/);
  // OSCAR is written for students, so the advisors filter leaves it out.
  await expect(page.getByRole("link", { name: /^OSCAR.*opens/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /^Careers in the Federal Judiciary.*opens/ }),
  ).toBeVisible();

  await page.goto("/resources?q=zzqxnothing");
  await expect(page.getByRole("heading", { name: "No resources match" })).toBeVisible();
});

test("a signed-in student bookmarks a resource and removes it", async ({ page }) => {
  await page.goto("/resources?category=fee-waivers");
  await expect(page.getByRole("link", { name: /Sign in to save/ }).first()).toBeVisible();

  await signInShared(page, "resources");
  await page.goto("/resources?category=fee-waivers");
  await page.getByRole("button", { name: "Save LSAC Fee Waivers" }).click();
  await expect(page.getByText("Saved to your resources.")).toBeVisible();

  await page.goto("/saved-resources");
  await expect(page.getByRole("heading", { name: "Your bookmarks (1)" })).toBeVisible();
  await page.getByLabel("Note (private)").fill("Apply before registering");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved.")).toBeVisible();
  await expect(page.getByLabel("Note (private)")).toHaveValue("Apply before registering");

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove LSAC Fee Waivers" }).click();
  await expect(page.getByRole("heading", { name: "Your bookmarks (0)" })).toBeVisible();
});
