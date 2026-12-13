import { expect, test } from "@playwright/test";
import { signInShared } from "./helpers";

/*
 * Experience Finder: filters are plain GET forms with shareable URLs, statuses are honest, and a
 * signed-in student can save a listing and track it with their own date. Needs a database with
 * published listings (npm run data:opportunities -- curated --publish).
 */

test.describe.configure({ mode: "serial" });

test("filters round-trip through a shareable URL and show status counts", async ({ page }) => {
  await page.goto("/experience?status=upcoming&pay=not_stated&pay=stipend&type=internship");
  const empty = page.getByText("No verified listings yet");
  test.skip(await empty.isVisible(), "No published listings in this database.");

  await expect(page.getByRole("navigation", { name: "Listings by status" })).toBeVisible();
  // The status counts say how many are accepting versus recurring/upcoming.
  await expect(
    page
      .getByRole("navigation", { name: "Listings by status" })
      .getByText(/Accepting applications: \d+/),
  ).toBeVisible();
  // Chips reflect the URL; each chip removes only its own filter.
  await expect(page.getByRole("link", { name: /Status: Upcoming or recurring/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pay: Pay not stated/ })).toBeVisible();
  await page.getByRole("link", { name: /Pay: Pay not stated/ }).click();
  await expect(page).toHaveURL(/pay=stipend/);
  await expect(page).not.toHaveURL(/pay=not_stated/);
  await expect(page).toHaveURL(/status=upcoming/);

  // Choosing filters in the form produces a URL that opens the same view.
  await page.goto("/experience");
  const filters = page.getByRole("form", { name: "Filter listings" });
  if (!(await filters.isVisible())) await page.getByText("Filters").first().click();
  await filters.getByLabel("Application status").selectOption("accepting");
  await filters.getByLabel("Pay not stated").check();
  await filters.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/status=accepting/);
  await expect(page).toHaveURL(/pay=not_stated/);
  const shared = page.url();
  await page.goto(shared);
  await expect(page.getByLabel("Application status")).toHaveValue("accepting");
  await expect(page.getByLabel("Pay not stated")).toBeChecked();
});

test("a student saves a listing and tracks it with a status and their own date", async ({
  page,
}) => {
  await page.goto("/experience");
  test.skip(
    await page.getByText("No verified listings yet").isVisible(),
    "No published listings in this database.",
  );
  await signInShared(page, "opp-track");
  await page.goto("/experience");
  const first = page.locator(`li h3 a[href^="/experience/"]`).first();
  const title = (await first.textContent())?.trim() ?? "";
  await first.click();
  await expect(page).toHaveURL(/\/experience\/[^/?#]+$/);
  // The shared account may have saved this listing in an earlier run.
  const save = page.getByRole("button", { name: "Save opportunity" });
  const alreadySaved = page.getByText(/^Saved ·/);
  await expect(save.or(alreadySaved)).toBeVisible();
  if (await save.isVisible()) {
    await save.click();
    await expect(page.getByText("Saved to your opportunities.")).toBeVisible();
  }
  await page.goto("/saved-opportunities");
  // Some listings have generic titles (for example "Internships") that also appear in menus, so
  // match the saved item by its own Status control.
  const item = page
    .locator("li", { hasText: title })
    .filter({ has: page.getByLabel("Status") })
    .first();
  await expect(item).toBeVisible();
  await item.getByLabel("Status").selectOption("applying");
  await item.getByLabel("Your target date").fill("2027-01-20");
  await item.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated.")).toBeVisible();
  await expect(item).toContainText("Your target date: January 20, 2027");
  await expect(page.getByRole("link", { name: "Export dates (.ics)" })).toBeVisible();
});
