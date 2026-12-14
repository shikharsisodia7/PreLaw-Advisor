import { expect, test, type Page } from "@playwright/test";
import { SCHOOL, signInShared, signUp } from "./helpers";

/**
 * The signed-in application portal, end to end: every record is created through the real UI,
 * survives a reload, shows up where it should (overview, notifications, calendar, exports) and
 * is invisible to a second student.
 */
test.describe.configure({ mode: "serial" });

/** A date-only string `days` from today, in the site's default zone (America/Los_Angeles). */
function day(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const FOLLOW_UP = day(3);
const DEPOSIT = day(5);
const SECOND_DEPOSIT = day(9);
const FEE = "85";

const owned: { app?: string; essay?: string; email?: string } = {};

/** The calendar export with folded lines joined, so long summaries can be matched. */
async function calendarText(page: Page): Promise<string> {
  return (await (await page.request.get("/api/deadlines/calendar")).text()).replaceAll("\r\n ", "");
}

async function expectFlash(page: Page, text: string | RegExp) {
  await expect(page.getByText(text).first()).toBeVisible();
}

test("a student builds a complete application record that persists", async ({ page }) => {
  owned.email = await signUp(page, "portal-a");

  // Profile: goals, preferred state and every institution attended.
  await page.getByLabel("Your goals").fill("Practice immigration law in California.");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expectFlash(page, "Profile saved.");
  await page.locator("#instName").fill("Foothill College");
  await page.getByLabel("Degree or credit").fill("Transfer credit");
  await page.locator("#instTranscript").selectOption("requested");
  await page.getByRole("button", { name: "Add institution" }).click();
  await expectFlash(page, "Institution added.");
  await page.reload();
  await expect(page.getByLabel("Your goals")).toHaveValue(
    "Practice immigration law in California.",
  );
  await expect(page.getByText("Foothill College", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Transcript status for Foothill College")).toHaveValue("requested");

  // Edit the institution after adding it; the transcript status is kept.
  await page.getByText("Edit details", { exact: false }).first().click();
  const edit = page.locator("#institutions details form");
  await edit.getByLabel("Location").fill("Los Altos Hills, CA");
  await edit.getByLabel("Started").fill("2019-09-01");
  await edit.getByLabel("Ended").fill("2020-06-15");
  await edit.getByRole("button", { name: /Save changes/ }).click();
  await expectFlash(page, "Institution updated.");
  await page.reload();
  await expect(page.locator("#institutions")).toContainText("Los Altos Hills, CA");
  await expect(page.getByLabel("Transcript status for Foothill College")).toHaveValue("requested");

  // Save the school and open an application for it.
  await page.goto(`/schools/${SCHOOL}?tab=application`);
  await page.getByRole("button", { name: "Add to my applications" }).click();
  await expect(page).toHaveURL(/\/applications\/[0-9a-f-]{36}/);
  owned.app = new URL(page.url()).pathname;

  // Checklist: a custom item marked "waiting" stays waiting and does not count as done.
  await page.getByLabel("Add your own item").fill("Dean's certification form");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expectFlash(page, "Item added.");
  const item = page.locator("li", { hasText: "Dean's certification form" });
  await item.getByRole("combobox").selectOption("waiting");
  await item.getByRole("button", { name: "Set" }).click();
  await expectFlash(page, "Checklist updated.");
  await page.reload();
  await expect(
    page.locator("li", { hasText: "Dean's certification form" }).getByRole("combobox"),
  ).toHaveValue("waiting");

  // Fee, paid.
  await page.getByLabel("Application fee ($)").fill(FEE);
  await page.getByLabel("Fee paid").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectFlash(page, "Application updated.");

  // Decision with a seat deposit date, and a scholarship offer.
  await page.getByLabel("Outcome").selectOption("admitted");
  await page.locator("#depositDeadline").fill(DEPOSIT);
  await page.locator("#secondDepositDeadline").fill(SECOND_DEPOSIT);
  await page.getByRole("button", { name: "Save decision" }).click();
  await expectFlash(page, "Decision saved.");
  // The second deposit has its own paid flag; once paid it leaves the calendar export.
  expect(await calendarText(page)).toContain("Second seat deposit");
  await page.getByRole("checkbox", { name: "2nd deposit paid" }).check();
  await page.locator("#secondDepositPaidOn").fill(day(0));
  // The flash from the first save is still on screen, so wait for this save's request.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST"),
    page.getByRole("button", { name: "Save decision" }).click(),
  ]);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "2nd deposit paid" })).toBeChecked();
  expect(await calendarText(page)).not.toContain("Second seat deposit");
  await page.getByLabel("Per year ($)").fill("30000");
  await page.getByRole("button", { name: "Add offer" }).click();
  await expectFlash(page, "Scholarship offer recorded.");

  // The unpaid seat deposit is a reminder until the student decides.
  await page.goto("/notifications");
  await expect(page.locator("#upcoming")).toContainText("Seat deposit");

  // Overview: fees and the final enrollment decision.
  await page.goto("/applications");
  const fees = page.locator("#fees");
  await expect(fees.getByRole("table")).toContainText("$85");
  await expect(fees.getByRole("table")).toContainText("Paid");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /I will attend/ }).click();
  await expectFlash(page, "Enrollment decision saved.");
  await page.reload();
  await expect(page.locator("#enrollment")).toContainText("You plan to attend");

  // Recommender with a follow-up date, assigned and tracked per school.
  await page.goto("/recommenders");
  await page.getByLabel("Name").last().fill("Prof. Rivera");
  await page.getByLabel("Follow up on").last().fill(FOLLOW_UP);
  await page.getByRole("button", { name: "Add recommender" }).click();
  await expectFlash(page, "Recommender saved.");
  const bySchool = page.locator("#by-school");
  await bySchool.getByRole("button", { name: /^Assign/ }).click();
  await expectFlash(page, "Recommenders updated.");
  await page
    .locator("#by-school")
    .getByLabel(/Letter status for Prof\. Rivera/)
    .selectOption("assigned_in_lsac");
  await page.locator("#by-school").getByRole("button", { name: /^Set/ }).click();
  await expectFlash(page, "Letter status updated.");
  await page.reload();
  await expect(
    page.locator("#by-school").getByLabel(/Letter status for Prof\. Rivera/),
  ).toHaveValue("assigned_in_lsac");
  await expect(page.locator("#by-school")).toContainText("School requirement:");

  // Essay with a saved version, printed and exported.
  await page.goto("/essays");
  await page.getByLabel("Title").fill("Personal statement");
  await page.getByRole("button", { name: "Create essay" }).click();
  await expect(page).toHaveURL(/\/essays\/[0-9a-f-]{36}/);
  owned.essay = new URL(page.url()).pathname;
  await page
    .getByLabel("Essay text")
    .fill("My grandmother's citizenship hearing changed my plans.");
  await page.getByRole("button", { name: "Save version" }).click();
  await expectFlash(page, "Saved as version 1.");
  await page.reload();
  await page.getByRole("link", { name: "Print or export" }).click();
  await expect(page).toHaveURL(/\/print$/);
  await expect(page.locator("article")).toContainText("citizenship hearing");
  const exported = await page.request.get(`/api${owned.essay}/export`);
  expect(exported.status()).toBe(200);
  expect(exported.headers()["content-disposition"]).toContain("personal-statement-v1.txt");
  expect(await exported.text()).toContain("My grandmother's citizenship hearing changed my plans.");

  // Activities feed the printable résumé.
  await page.goto("/activities");
  await page.getByLabel("Type of experience").selectOption("leadership");
  await page.getByLabel("Role or title").fill("President, Pre-Law Society");
  await page.getByLabel("Organization").fill("Foothill College");
  await page.getByRole("button", { name: /Add activity|Save activity/ }).click();
  await expect(page.getByText("President, Pre-Law Society").first()).toBeVisible();
  await page.goto("/activities/resume");
  await expect(page.locator("article")).toContainText("President, Pre-Law Society");
});

test("notifications and the calendar come from those records and can be tuned", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.locator("#email").fill(owned.email!);
  await page.locator("#password").fill("Correct-Horse-9-Battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/sign-in/);

  await page.goto("/notifications");
  await expect(page.getByText("Follow up with Prof. Rivera")).toBeVisible();
  // The enrollment choice moved the application to "attending", so no deposit reminder.
  await expect(page.locator("#activity")).toContainText("You changed the status to Attending");

  // Turn recommender notices off; the setting persists and the notice disappears.
  await page.getByRole("checkbox", { name: /Recommenders/ }).uncheck();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expectFlash(page, "Notification settings saved.");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Recommenders/ })).not.toBeChecked();
  await expect(page.getByText("Follow up with Prof. Rivera")).toHaveCount(0);
  await expect(page.getByText(/1 category is turned off/)).toBeVisible();
  await page.getByRole("checkbox", { name: /Recommenders/ }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Follow up with Prof. Rivera")).toBeVisible();

  // Month view: the follow-up appears in the grid and in the list beneath it.
  await page.goto(`/deadlines?view=calendar&month=${FOLLOW_UP.slice(0, 7)}`);
  const grid = page.getByRole("table", { name: /Calendar for/ });
  await expect(grid.getByRole("link", { name: "Follow-up: Prof. Rivera" })).toBeVisible();
  await expect(page.getByRole("table", { name: /Other dates in/ })).toContainText(
    "Follow up with Prof. Rivera",
  );

  // ICS export: a valid calendar with the follow-up as an all-day event.
  const ics = await page.request.get("/api/deadlines/calendar");
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  const body = await ics.text();
  expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(body).toContain(`DTSTART;VALUE=DATE:${FOLLOW_UP.replaceAll("-", "")}`);
  expect(body).toContain("Follow-up: Follow up with Prof. Rivera");
});

test("a second student cannot see or reach the first student's records", async ({ page }) => {
  // Any other student will do: the shared account never holds the first student's records.
  await signInShared(page, "portal-b");
  for (const path of [owned.app!, owned.essay!, `${owned.essay!}/print`]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
  }
  const exported = await page.request.get(`/api${owned.essay!}/export`);
  expect(exported.status()).toBe(404);

  await page.goto("/notifications");
  await expect(page.getByText("Follow up with Prof. Rivera")).toHaveCount(0);
  await page.goto("/recommenders");
  await expect(page.getByText("Prof. Rivera")).toHaveCount(0);
  await page.goto("/profile");
  await expect(page.getByText("Foothill College")).toHaveCount(0);
  const ics = await page.request.get("/api/deadlines/calendar");
  expect(await ics.text()).not.toContain("Prof. Rivera");
});
