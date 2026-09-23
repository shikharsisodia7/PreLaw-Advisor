import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { expect, test } from "@playwright/test";
import { SCHOOL, signUp } from "./helpers";

test.describe.configure({ mode: "serial" });

test("an applicant can run a full application workflow", async ({ page }) => {
  await signUp(page, "flow");

  // Profile + scores
  await page.getByLabel("LSAT", { exact: true }).fill("164");
  await page.getByRole("button", { name: "Add score" }).click();
  await expect(page.getByText("Score added.")).toBeVisible();
  await page.getByLabel("Self-reported GPA").fill("3.72");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  // School page shows descriptive positioning, then save + compare selection
  await page.goto(`/schools/${SCHOOL}`);
  await expect(page.getByText(/Your highest LSAT: 164 —/)).toBeVisible();
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await expect(page.getByRole("button", { name: /^Saved/ }).first()).toBeVisible();

  // Create an application
  await page.goto(`/schools/${SCHOOL}?tab=application`);
  await page.getByRole("button", { name: "Add to my applications" }).click();
  await expect(page).toHaveURL(/\/applications\/[0-9a-f-]{36}/);
  const appUrl = page.url();
  await expect(
    page.getByText("Read the school's official application instructions", { exact: true }),
  ).toBeVisible();

  // Custom checklist item + status
  await page.getByLabel("Add your own item").fill("Ask for résumé feedback");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.getByText("Item added.")).toBeVisible();
  const item = page.locator("li", { hasText: "Ask for résumé feedback" });
  await item.getByRole("combobox").selectOption("complete");
  await item.getByRole("button", { name: "Set" }).click();
  await expect(page.getByText("Checklist updated.")).toBeVisible();

  // Essay with versions, linked to the application
  await page.goto("/essays");
  await page.getByLabel("Title").fill("Master personal statement");
  await page.getByLabel("Word limit").fill("20");
  await page.getByRole("button", { name: "Create essay" }).click();
  await expect(page).toHaveURL(/\/essays\/[0-9a-f-]{36}/);
  await page
    .getByLabel("Essay text")
    .fill("I first understood the law when my family faced an eviction notice.");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Saved as version 1.")).toBeVisible();
  await page.getByRole("button", { name: "Use" }).first().click();
  await expect(page.getByText("Applications updated.")).toBeVisible();

  // Recommender
  await page.goto("/recommenders");
  await page.getByLabel("Name").last().fill("Prof. Ada Example");
  await page.getByRole("button", { name: "Add recommender" }).click();
  await expect(page.getByText("Recommender saved.")).toBeVisible();

  // Deadline
  await page.goto("/deadlines");
  await page.getByLabel("Title").fill("Scholarship essay due");
  await page.getByLabel("Date").fill("2027-01-15");
  await page.getByRole("button", { name: "Add deadline" }).click();
  await expect(page.getByText("Deadline added.")).toBeVisible();
  await expect(page.getByText("No time published").first()).toBeVisible();
  const ics = await page.request.get("/api/deadlines/calendar");
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  const body = await ics.text();
  expect(body).toContain("DTSTART;VALUE=DATE:20270115");
  expect(body).toContain("Scholarship essay due");

  // Decision + scholarship offer
  await page.goto(appUrl);
  await page.getByLabel("Outcome").selectOption("admitted");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Decision saved.")).toBeVisible();
  await page.getByLabel("Per year ($)").fill("25000");
  await page.getByRole("button", { name: "Add offer" }).click();
  await expect(page.getByText("Scholarship offer recorded.")).toBeVisible();

  // Cost comparison uses the recorded offer
  await page.goto("/costs");
  await expect(page.getByRole("table")).toContainText("$25,000");

  // Private document upload + download
  await page.goto("/documents");
  const pdf = path.join(os.tmpdir(), `resume-${Date.now()}.pdf`);
  fs.writeFileSync(pdf, "%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");
  await page.getByLabel("File").setInputFiles(pdf);
  await page.getByLabel("Title").fill("Résumé v1");
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByRole("link", { name: "Résumé v1" })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Résumé v1" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);

  // Dashboard summarizes it all
  await page.goto("/dashboard");
  await expect(page.getByText("What to work on next")).toBeVisible();
  await expect(page.getByText("Scholarship essay due").first()).toBeVisible();
});

test("spoofed file types are rejected", async ({ page }) => {
  await signUp(page, "upload");
  await page.goto("/documents");
  const fake = path.join(os.tmpdir(), `fake-${Date.now()}.pdf`);
  fs.writeFileSync(fake, "MZ this is not a pdf");
  await page.getByLabel("File").setInputFiles(fake);
  await page.getByLabel("Title").fill("Fake");
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByText(/do not look like a valid PDF/)).toBeVisible();
});

test("the advisor answers from cited records about saved schools", async ({ page }) => {
  await signUp(page, "advisor");
  await page.goto(`/schools/${SCHOOL}`);
  await page.getByRole("button", { name: /^Save Santa Clara/ }).click();
  await expect(page.getByRole("button", { name: /^Saved/ }).first()).toBeVisible();
  await page.goto("/advisor");
  await page.getByRole("checkbox", { name: /Santa Clara/ }).check();
  await page
    .getByLabel("Your question")
    .fill("What was the median LSAT for the latest entering class?");
  await page.getByRole("button", { name: "Ask" }).click();
  // Either a generated explanation or the documented fallback — both must show the sourced records.
  await expect(page.getByRole("heading", { name: /^(Generated explanation|Answer)$/ })).toBeVisible(
    { timeout: 60_000 },
  );
  await expect(
    page.getByText("Santa Clara University Law School — ABA required disclosures"),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /chance of admission|probability of admission/i,
  );
});
