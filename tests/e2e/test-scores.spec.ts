import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

/**
 * JD-Next and GRE scores entered on the profile appear as their own kinds in the LSAT Center,
 * never among LSAT attempts, and the GRE history page charts them with a data table.
 */
test("JD-Next and GRE scores are listed apart from the LSAT", async ({ page }) => {
  await signUp(page, "tests");
  const add = async (fill: () => Promise<void>, date: string) => {
    await page.goto("/profile#testing");
    await fill();
    await page.locator("#testDate").fill(date);
    await page.getByRole("button", { name: "Add score" }).click();
    await expect(page.getByText("Score added.")).toBeVisible();
  };

  // An off-scale JD-Next score is refused with the published scale in the message.
  await page.goto("/profile#testing");
  await page.locator("#test").selectOption("jd_next");
  await page.locator("#jdNextScore").evaluate((el: HTMLInputElement) => {
    el.removeAttribute("step");
  });
  await page.locator("#jdNextScore").fill("795");
  await page.getByRole("button", { name: "Add score" }).click();
  await expect(page.getByText("A JD-Next score is 400–1,000 in 10-point steps.")).toBeVisible();

  await add(async () => {
    await page.locator("#test").selectOption("jd_next");
    await page.locator("#jdNextScore").fill("790");
  }, "2026-08-15");
  await add(async () => {
    await page.locator("#test").selectOption("gre");
    await page.locator("#greVerbal").fill("156");
    await page.locator("#greQuant").fill("151");
    await page.locator("#greWriting").fill("4.5");
  }, "2026-05-01");
  await add(async () => {
    await page.locator("#test").selectOption("gre");
    await page.locator("#greVerbal").fill("160");
    await page.locator("#greQuant").fill("154");
    await page.locator("#greWriting").fill("5");
  }, "2026-07-01");

  await page.goto("/profile#testing");
  await expect(page.locator("#testing")).toContainText("JD-Next 790");

  // LSAT Center score history: no LSAT attempts, and each other test in its own table.
  await page.goto("/lsat/scores");
  await expect(page.getByText("No attempts yet")).toBeVisible();
  const other = page.getByRole("region", { name: "Other admissions tests" });
  await expect(other.getByRole("table", { name: /JD-Next/ })).toContainText("790");
  await expect(other.getByRole("table", { name: /GRE/ })).toContainText("160");

  // GRE history: latest figures, a chart with its data table, and the descriptive note.
  await page.goto("/lsat/gre");
  await expect(page.getByRole("heading", { name: "GRE history" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Official GRE Verbal and Quantitative/ }),
  ).toBeVisible();
  const history = page.getByRole("table", { name: "Your official GRE scores, newest first" });
  await expect(history.locator("tbody tr")).toHaveCount(2);
  await expect(history.locator("tbody tr").first()).toContainText("160");
  await expect(page.getByText("never converts a GRE score to an LSAT score")).toBeVisible();
});
