import { expect, test } from "@playwright/test";

test("quick search opens with Ctrl+K, finds a school and opens it", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: /Search schools, areas of law and pages/ });
  await expect(box).toBeFocused();
  await box.fill("yale");
  const option = page.getByRole("option", { name: /Yale Law School/ });
  await expect(option).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/schools\/yale-law-school/);
});

test("quick search closes with Escape and lists pages when empty", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("option", { name: /Compare schools/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("directory column headings sort, filters apply at once, chips remove filters", async ({
  page,
}) => {
  await page.goto("/schools");
  await page.getByRole("link", { name: /Median LSAT/ }).click();
  await expect(page).toHaveURL(/sort=lsat_desc/);
  await expect(page.locator("th[aria-sort='descending']")).toContainText("Median LSAT");

  await page.getByLabel("ABA-approved part-time program", { exact: false }).check();
  await expect(page).toHaveURL(/partTime=1/);
  const chip = page.getByRole("link", { name: /Part-time program/ });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page).not.toHaveURL(/partTime=1/);
});

test("home page draws the tile map and LSAT distribution from real data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /California: \d+ schools/ })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Distribution of the median LSAT across \d+ schools/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /California: \d+ schools/ }).click();
  await expect(page).toHaveURL(/state=CA/);
});
