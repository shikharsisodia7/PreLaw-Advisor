import { expect, test } from "@playwright/test";

// Needs `npm run data:bar-jurisdictions` and `npm run data:bar-requirements` on the E2E database.

test("a jurisdiction page shows sourced current rules apart from announced changes", async ({
  page,
}) => {
  await page.goto("/bar-admission/ny");
  await expect(page.getByRole("heading", { name: "Bar admission in New York" })).toBeVisible();

  const current = page.locator("#requirements");
  const motion = current.locator('[data-field="admission_on_motion"]');
  await expect(motion).toContainText("5 of the past 7 years of practice");
  await expect(motion.getByRole("link", { name: /Chart 14/ })).toHaveAttribute(
    "href",
    "https://reports.ncbex.org/charts/chart-14/",
  );
  await expect(motion).toContainText("Read December 12, 2026");
  await expect(current.locator('[data-field="ube_transfer"]')).toContainText("266 or higher");
  await expect(current.locator('[data-field="mpre_validity"]')).toContainText("4 years");
  // A NextGen date still ahead is an announced change, not a current rule.
  await expect(current.locator('[data-field="nextgen_exam"]')).toHaveCount(0);
  await expect(page.locator("#announced [data-field='nextgen_exam']")).toContainText(
    "scheduled for July 2028",
  );
  await expect(page.getByText("not legal advice about your own eligibility")).toBeVisible();
});

test("a field without a published value says so and names the authority", async ({ page }) => {
  await page.goto("/bar-admission/ar");
  await expect(page.locator("#requirements [data-field='nextgen_exam']")).toContainText(
    "Not reported, check with Arkansas State Board of Law Examiners",
  );
});

test("the compare view lines up requirements with their sources", async ({ page }) => {
  await page.goto("/bar-admission?compare=CA,NY#compare");
  const table = page.locator("#compare table");
  const row = (name: string) => table.locator("tr", { has: page.getByRole("rowheader", { name }) });
  await expect(row("Admission on motion (without an exam)")).toContainText(
    "Does not offer admission on motion.",
  );
  await expect(row("UBE score transfer")).toContainText("non-UBE jurisdiction");
  await expect(row("UBE score transfer")).toContainText("266 or higher");
  await expect(row("Bar exam format").getByRole("link", { name: /Chart 9/ })).toBeVisible();
  await expect(row("Announced changes")).toContainText("July 2028");
  await expect(page.locator("#compare")).toContainText("not legal advice");
});
