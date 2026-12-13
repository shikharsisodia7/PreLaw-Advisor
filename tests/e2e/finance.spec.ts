import { expect, test } from "@playwright/test";
import { signInShared } from "./helpers";

test("scenario prefill uses published part-time tuition and never the full-time figure", async ({
  page,
}) => {
  await signInShared(page, "prefill-track");
  await page.goto("/finances/new");
  const prefill = async (school: string, track: "Full-time" | "Part-time") => {
    await page.locator("#prefill").selectOption({ label: school });
    await page.getByLabel("Track").selectOption({ label: track });
    await page.getByRole("button", { name: "Prefill" }).click();
    await expect(page).toHaveURL(/prefill=/);
  };

  // Fordham publishes an annual part-time rate.
  await prefill("Fordham University School of Law", "Part-time");
  // The prefill report, not the loading placeholder (also an <output>, labelled "Loading").
  const report = page.locator('output:not([aria-label="Loading"])');
  await expect(report).toContainText("part-time figures");
  await expect(report).toContainText("$58,560");
  await expect(page.locator("#tuitionAnnual")).toHaveValue("58560");

  // Berkeley publishes no part-time tuition: the field stays blank and the page says so.
  await prefill("University of California, Berkeley School of Law", "Part-time");
  await expect(report).toContainText("full-time figure is not used");
  await expect(page.locator("#tuitionAnnual")).toHaveValue("");
});

test("costs page lists LSAC's published fees with source and date", async ({ page }) => {
  await signInShared(page, "lsac-fees");
  await page.goto("/costs");
  const fees = page.getByRole("table", { name: /LSAC fees/ });
  await expect(fees).toContainText("LSAT registration");
  await expect(fees).toContainText("$253");
  await expect(fees).toContainText("Credential Assembly Service (CAS)");
  await expect(fees).toContainText("$219");
  await expect(fees).toContainText("Read December 12, 2026");
  await expect(fees.getByRole("link", { name: /LSAC: LSAT & CAS Fees/ })).toHaveAttribute(
    "href",
    "https://www.lsac.org/lsat/register-lsat/lsat-cas-fees",
  );
});

test("a scenario with a school shows its published outcomes beside the debt figures", async ({
  page,
}) => {
  await signInShared(page, "scenario-outcomes");
  await page.goto("/finances/new");
  await page.locator("#prefill").selectOption({ label: "Santa Clara University Law School" });
  await page.getByRole("button", { name: "Prefill" }).click();
  await expect(page).toHaveURL(/prefill=/);
  await page.getByRole("button", { name: "Save scenario" }).click();
  await expect(page).toHaveURL(/\/finances\/[0-9a-f-]{36}/);
  const panel = page.getByRole("complementary", { name: "Published outcomes" });
  await expect(panel).toContainText("Full-time, long-term bar-passage-required jobs");
  await expect(panel).toContainText("Full-time, long-term J.D.-advantage jobs");
  await expect(panel).toContainText("First-time bar passage");
  await expect(panel).toContainText(/Class of \d{4}, ABA \d{4} employment report/);
  await expect(panel).toContainText("not combined with your costs into any score");
  // The panel sits in the repayment section, beside the debt figures.
  await expect(
    page.getByRole("region", { name: "Repayment estimate" }).getByRole("complementary"),
  ).toHaveAccessibleName("Published outcomes");
});
