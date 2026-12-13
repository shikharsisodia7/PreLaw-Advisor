import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { signUp } from "./helpers";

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
