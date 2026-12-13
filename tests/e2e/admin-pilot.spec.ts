import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { auditDark, useDark } from "./dark";
import { SCHOOL, backdateFormStart, signIn, signUp } from "./helpers";

/**
 * Administrator workflow for pilot feedback: a student files a report, an admin reviews and
 * resolves it with a note, queues a data job for the school and exports coverage.
 * Needs direct database access to grant the admin role, so it runs locally only.
 */
test.describe.configure({ mode: "serial" });
// Skipped against a deployed site (E2E_BASE_URL): the test grants roles directly in the database.
test.skip(!!process.env.E2E_BASE_URL, "grants roles directly in the database");

let adminEmail = "";

test("admin reviews a student report, queues a data job and exports coverage", async ({
  page,
  browser,
}) => {
  // A student (no account) files a report.
  const student = await browser.newPage();
  await student.goto(`/report?school=${SCHOOL}&section=costs&field=Resident%20tuition`);
  await student.locator("#category").selectOption("incorrect_statistic");
  const marker = `Admin E2E ${Date.now()}: resident tuition looks like last year's figure.`;
  await student.locator("#description").fill(marker);
  await backdateFormStart(student);
  await student.getByRole("button", { name: "Send report" }).click();
  const status = await student.getByRole("status").textContent();
  const number = status!.match(/#(\d+)/)![1]!;
  await student.close();

  // An admin finds it in the queue.
  const email = await signUp(page, "pilot-admin");
  adminEmail = email;
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["tsx", "scripts/admin/grant-role.ts", email],
    { stdio: "pipe", shell: process.platform === "win32" },
  );
  await page.goto("/admin");
  await expect(page.getByText("New issue reports")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Resolved", exact: true })).toBeVisible();
  await page.goto("/admin/issues");
  await page.getByRole("link", { name: `#${number}` }).click();
  await expect(page.getByText(marker)).toBeVisible();
  await expect(page.getByText("Anonymous")).toBeVisible();

  // Closing without a note is refused.
  await page.locator("#status").selectOption("resolved");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /needs a note/ })).toBeVisible();

  // With a note it is resolved and the history records it.
  await page.locator("#status").selectOption("resolved");
  await page
    .locator("#resolutionNote")
    .fill("Checked the 2025 Standard 509 report; the published tuition matches. No change.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(page.getByText(/→ Resolved/)).toBeVisible();

  // Start from an empty queue (an aborted earlier run may have left a request behind).
  await page.goto("/admin/jobs");
  while (await page.getByRole("button", { name: "Cancel" }).count()) {
    await page.getByRole("button", { name: "Cancel" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "Cancelled." })).toBeVisible();
  }

  // Queue a 509 re-run for the school from its data-health page.
  await page.goto(`/admin/health/${SCHOOL}`);
  await page.getByRole("heading", { name: "Re-run a data job for this school" }).isVisible();
  await page.locator(`#job-reason-${SCHOOL}`).fill(`issue report #${number}`);
  await page.getByRole("button", { name: "Queue job" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Queued/ })).toBeVisible();
  await page.goto("/admin/jobs");
  await expect(page.getByText(`issue report #${number}`)).toBeVisible();
  // Queuing the same job twice is refused.
  await page.goto(`/admin/health/${SCHOOL}`);
  await page.getByRole("button", { name: "Queue job" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /already queued/ })).toBeVisible();
  // Cancel it so the local queue stays empty.
  await page.goto("/admin/jobs");
  await page.getByRole("button", { name: "Cancel" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Cancelled." })).toBeVisible();

  // Coverage export.
  const csv = await page.request.get("/api/admin/coverage?format=csv");
  expect(csv.status()).toBe(200);
  const body = await csv.text();
  expect(body.split("\n")[0]).toContain('"coverage_state"');
  expect(body).toContain("Santa Clara");
});

// Reuses the admin from the test above: sign-up is rate limited per IP, and the suite is close
// to the limit.
test("admin screens pass the accessibility rules in dark mode", async ({ page }) => {
  test.setTimeout(240_000);
  await useDark(page);
  await signIn(page, adminEmail);
  for (const url of [
    "/admin",
    "/admin/changes",
    "/admin/health",
    "/admin/crawl",
    "/admin/unresolved",
    "/admin/audit",
    // An unknown record falls back to a document rendered in the browser; the theme must survive it.
    "/admin/sources/00000000-0000-0000-0000-000000000000",
  ])
    await auditDark(page, url);
});
