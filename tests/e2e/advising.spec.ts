import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { signIn, signUp } from "./helpers";

/**
 * A student controls what an advisor sees, and a change applies on the advisor's very next page
 * load: the student shares LSAT history, revokes it, then ends the connection. Needs direct
 * database access to grant the admin role (which then grants the advisor role through the
 * console), so it runs locally only.
 */
test.describe.configure({ mode: "serial" });
test.skip(!!process.env.E2E_BASE_URL, "grants roles directly in the database");

function grantAdmin(email: string) {
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["tsx", "scripts/admin/grant-role.ts", email],
    { stdio: "pipe", shell: process.platform === "win32" },
  );
}

/** The advisor set up by the first test, reused by the essay test (serial file). */
let advisorAccount = "";

/** The "Shared since …" / "Not shared" badge in the LSAT panel's header. */
async function lsatBadge(page: Page) {
  return page.locator("#lsat").getByText(/^(Shared since .+|Not shared)$/);
}

test("a student revokes, and the advisor's next page load no longer shows it", async ({
  page: advisor,
  browser,
}) => {
  // The advisor: an admin grants them the advisor role in the console.
  const advisorEmail = await signUp(advisor, "advisor");
  advisorAccount = advisorEmail;
  grantAdmin(advisorEmail);
  await advisor.goto("/admin/advisors");
  await advisor.locator("#g-email").fill(advisorEmail);
  await advisor.locator("#g-role").selectOption("peer_advisor");
  await advisor.locator("#g-name").fill("E2E Advisor");
  await advisor.getByRole("button", { name: "Grant role" }).click();
  await expect(advisor.getByRole("status")).toBeVisible();
  await advisor.goto("/advisor-portal/profile");
  const code = (await advisor.locator('[aria-label^="Invite code"]').textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{8,16}$/);

  // The student connects with the code; the advisor accepts.
  const ctx = await browser.newContext();
  const student = await ctx.newPage();
  await signUp(student, "advisee");
  await student.goto("/advising");
  await student.locator("#code").fill(code);
  await student.getByRole("button", { name: "Send request" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  await advisor.goto("/advisor-portal");
  await advisor.getByRole("button", { name: "Accept" }).first().click();
  await expect(advisor.getByRole("status")).toBeVisible();
  await advisor.goto("/advisor-portal/students");
  await advisor.getByRole("link", { name: "E2E advisee" }).click();
  await expect(advisor).toHaveURL(/\/advisor-portal\/students\/[^/]+$/);
  const recordUrl = advisor.url();
  await expect(await lsatBadge(advisor)).toHaveText(/Not shared/);

  // The student shares LSAT history: the advisor's next load shows it.
  await student.goto("/advising");
  await student.getByRole("link", { name: "Choose what to share" }).click();
  await student.getByRole("checkbox", { name: /LSAT history/ }).check();
  await student.getByRole("button", { name: "Save sharing choices" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  await advisor.goto(recordUrl);
  await expect(await lsatBadge(advisor)).toHaveText(/Shared since/);
  await advisor.goto(`${recordUrl}/readiness`);
  await expect(advisor.getByRole("region", { name: "Testing" })).not.toContainText(
    "Not shared by the student",
  );

  // The student revokes it: the advisor's very next load no longer shows it.
  await student.getByRole("button", { name: /^Revoke LSAT history/ }).click();
  await expect(student.getByRole("status").filter({ hasText: "Revoked." })).toBeVisible();
  await advisor.goto(recordUrl);
  await expect(await lsatBadge(advisor)).toHaveText(/Not shared/);
  await advisor.goto(`${recordUrl}/readiness`);
  await expect(advisor.getByRole("region", { name: "Testing" })).toContainText(
    "Not shared by the student",
  );

  // The student ends the connection: the advisor's next load of the record is a 404.
  await student.goto("/advising");
  student.once("dialog", (d) => d.accept());
  await student.getByRole("button", { name: "End connection" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  for (const url of [recordUrl, `${recordUrl}/print`, `${recordUrl}/readiness`]) {
    const res = await advisor.goto(url);
    expect(res?.status(), url).toBe(404);
  }
  await ctx.close();
});

test("an advisor comments on a shared essay version, and the student sees and resolves it", async ({
  page: advisor,
  browser,
}) => {
  // The same advisor as the first test (already granted the role), to stay inside the
  // sign-up limit. Their earlier student connection has ended, so it does not interfere.
  expect(advisorAccount, "the first advising test sets up the advisor").not.toBe("");
  await signIn(advisor, advisorAccount);
  await advisor.goto("/advisor-portal/profile");
  const code = (await advisor.locator('[aria-label^="Invite code"]').textContent())!.trim();

  // The student writes an essay with one saved version, connects and shares that essay.
  const ctx = await browser.newContext();
  const student = await ctx.newPage();
  await signUp(student, "essay-advisee");
  await student.goto("/essays");
  await student.getByLabel("Title").fill("Comment round trip statement");
  await student.getByRole("button", { name: "Create essay" }).click();
  await expect(student).toHaveURL(/\/essays\/[0-9a-f-]{36}/);
  const essayUrl = student.url();
  await student.getByLabel("Essay text").fill("Law first mattered to me at a tenants' meeting.");
  await student.getByRole("button", { name: "Save version" }).click();
  await expect(student.getByText("Saved as version 1.")).toBeVisible();

  await student.goto("/advising");
  await student.locator("#code").fill(code);
  await student.getByRole("button", { name: "Send request" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  await advisor.goto("/advisor-portal");
  await advisor.getByRole("button", { name: "Accept" }).first().click();
  await expect(advisor.getByRole("status")).toBeVisible();

  await student.goto("/advising");
  await student.getByRole("link", { name: "Choose what to share" }).click();
  await student.getByRole("checkbox", { name: /Comment round trip statement/ }).check();
  await student.getByRole("button", { name: "Save sharing choices" }).click();
  await expect(student.getByRole("status")).toBeVisible();

  // The advisor comments on version 1 from the student's record.
  await advisor.goto("/advisor-portal/students");
  await advisor.getByRole("link", { name: "E2E essay-advisee" }).click();
  await expect(advisor).toHaveURL(/\/advisor-portal\/students\/[^/]+$/);
  const recordUrl = advisor.url();
  const essays = advisor.locator("#essays");
  await essays
    .getByLabel("Comment on version 1")
    .fill("Open with the tenants' meeting itself, then explain why it mattered.");
  await essays.getByRole("button", { name: "Add comment" }).click();
  await expect(advisor.getByText("Comment saved.")).toBeVisible();
  const advisorList = advisor.getByRole("list", { name: "Advisor comments" });
  await expect(advisorList).toContainText("Open with the tenants' meeting itself");
  await expect(advisorList).toContainText("On version 1");

  // The student sees it in the essay editor, marked with its version, and resolves it.
  await student.goto(essayUrl);
  const comments = student.locator("#comments");
  await expect(comments).toContainText("Open with the tenants' meeting itself");
  await expect(comments).toContainText("On version 1");
  await expect(comments).toContainText("E2E Advisor");
  await expect(comments.getByText("Open", { exact: true })).toBeVisible();
  await comments.getByRole("button", { name: "Mark resolved" }).click();
  await expect(student.getByText("Comment resolved.")).toBeVisible();
  await expect(student.locator("#comments")).toContainText(/Resolved /);
  await expect(student.locator("#comments").getByRole("button", { name: "Reopen" })).toBeVisible();

  // The advisor sees the resolution; after the student stops sharing, the comment is hidden from
  // the advisor but stays with the student.
  await advisor.goto(recordUrl);
  await expect(advisor.getByRole("list", { name: "Advisor comments" })).toContainText(/Resolved /);
  await student.goto("/advising");
  await student.getByRole("link", { name: "Choose what to share" }).click();
  await student.getByRole("checkbox", { name: /Comment round trip statement/ }).uncheck();
  await student.getByRole("button", { name: "Save sharing choices" }).click();
  await expect(student.getByRole("status")).toBeVisible();
  await advisor.goto(recordUrl);
  await expect(advisor.locator("#essays")).not.toContainText("Open with the tenants' meeting");
  await student.goto(essayUrl);
  await expect(student.locator("#comments")).toContainText("Open with the tenants' meeting itself");
  await ctx.close();
});
