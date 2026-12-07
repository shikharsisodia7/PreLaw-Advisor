import { expect, test } from "@playwright/test";
import { signInShared } from "./helpers";

test("bar planning saves and clears target jurisdictions", async ({ page }) => {
  test.setTimeout(120_000);
  await signInShared(page, "bar");
  await page.goto("/bar-planning");
  const targets = page.getByRole("region", { name: "Target jurisdictions" });
  await targets.getByLabel("California", { exact: true }).check();
  await targets.getByLabel("New York", { exact: true }).check();
  await targets.getByRole("button", { name: "Save as my targets" }).click();
  await expect(page.getByText("Target jurisdictions saved.")).toBeVisible();

  // A fresh visit with no selection in the address shows the saved targets.
  await page.goto("/bar-planning");
  await expect(targets.getByText("Showing your saved targets")).toBeVisible();
  await expect(targets.getByText("CA, NY")).toBeVisible();

  await targets.getByRole("button", { name: "Clear saved targets" }).click();
  await expect(page.getByText("Saved target jurisdictions cleared.")).toBeVisible();
  await page.goto("/bar-planning");
  await expect(targets.getByText("Showing your saved targets")).toHaveCount(0);
});
