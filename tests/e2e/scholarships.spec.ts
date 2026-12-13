import { expect, test } from "@playwright/test";
import { signInShared } from "./helpers";

/*
 * Scholarship Finder: search, filter, open a record and save it. Seed records load as pending
 * review, so a fresh database has no listed scholarships; the flow is skipped until a reviewer
 * has listed at least one (or the site owner ran `npm run data:scholarships -- --publish-reviewed`).
 */

test("the directory explains itself and unknown records return 404", async ({ page }) => {
  const res = await page.goto("/scholarships");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Aid guidance stays on the page whatever the catalog holds.
  await expect(page.getByRole("link", { name: /studentaid\.gov|FAFSA/i }).first()).toBeVisible();
  const missing = await page.goto("/scholarships/no-such-scholarship-e2e");
  expect(missing?.status()).toBe(404);
});

test("search, filter and save a scholarship", async ({ page }) => {
  await page.goto("/scholarships?status=open");
  const first = page.locator('a[href^="/scholarships/"]').first();
  test.skip((await first.count()) === 0, "No listed scholarships in this database.");

  // Filters are reflected in a shareable URL.
  await page.goto("/scholarships?stage=law_student&sort=name");
  await expect(page).toHaveURL(/stage=law_student/);
  await expect(page).toHaveURL(/sort=name/);

  // Search narrows to a known listing by its own name.
  await page.goto("/scholarships");
  const link = page.locator('main a[href^="/scholarships/"]').first();
  const name = (await link.innerText()).trim();
  await page.goto(`/scholarships?q=${encodeURIComponent(name.slice(0, 40))}`);
  await expect(page.getByRole("link", { name }).first()).toBeVisible();

  // Save it from the detail page as a signed-in student.
  await signInShared(page, "scholarships");
  await page.goto(`/scholarships?q=${encodeURIComponent(name.slice(0, 40))}`);
  await page.getByRole("link", { name }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name.slice(0, 20));
  const save = page.getByRole("button", { name: /Save scholarship/ });
  if (await save.count()) await save.click();
  await expect(page.getByText(/Saved/).first()).toBeVisible();

  await page.goto("/saved-scholarships");
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
});
