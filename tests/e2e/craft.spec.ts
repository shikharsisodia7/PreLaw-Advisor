import { expect, test } from "@playwright/test";

test("site search opens with Ctrl+K, finds a school and opens it from the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  // The shortcut is registered on hydration.
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: /Search law schools, areas of law/ });
  await expect(box).toBeFocused();
  await box.fill("yale");
  const option = page.getByRole("option", { name: /Yale Law School/ });
  await expect(option).toBeVisible();
  // The first suggestion searches the directory; arrow down to the school itself.
  while ((await option.getAttribute("aria-selected")) !== "true") await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/schools\/yale-law-school/);
});

test("the header search combobox suggests a school from part of its name", async ({ page }) => {
  await page.goto("/schools");
  const box = page.getByRole("combobox", { name: /Search law schools, areas of law/ });
  await box.fill("santa cl");
  await expect(box).toHaveAttribute("aria-expanded", "true");
  const listbox = page.getByRole("listbox");
  const option = listbox.getByRole("option", { name: /Santa Clara University Law School/ });
  await expect(option).toBeVisible();
  // Clicking an option opens it (pointer selection is handled by the listbox).
  await option.click();
  await expect(page).toHaveURL(/\/schools\/santa-clara-university-law-school/);
});

test("site search suggests pages and Escape closes then clears", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("combobox", { name: /Search law schools, areas of law/ });
  await box.fill("compare");
  await expect(page.getByRole("option", { name: /Compare schools/ })).toBeVisible();
  await expect(box).toHaveAttribute("aria-expanded", "true");
  await box.press("Escape");
  await expect(box).toHaveAttribute("aria-expanded", "false");
  await expect(box).toHaveValue("compare");
  await box.press("Escape");
  await expect(box).toHaveValue("");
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

test("home page draws the LSAT distribution from real data", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("img", { name: /Distribution of the median LSAT across \d+ schools/ }),
  ).toBeVisible();
});
