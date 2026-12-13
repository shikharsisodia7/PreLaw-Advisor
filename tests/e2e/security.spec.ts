import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { SCHOOL, signInShared, signOut, signUp } from "./helpers";

test.describe.configure({ mode: "serial" });

let appUrl = "";
let docHref = "";

test("unauthenticated visitors are sent to sign-in with a safe return path", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard/);
  await page.goto("/sign-in?next=https://evil.example/steal");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("user A creates private records", async ({ page }) => {
  await signUp(page, "owner");
  await page.goto(`/schools/${SCHOOL}?tab=application`);
  await page.getByRole("button", { name: "Add to my applications" }).click();
  await expect(page).toHaveURL(/\/applications\/[0-9a-f-]{36}/);
  appUrl = new URL(page.url()).pathname;
  await page.goto("/documents");
  const pdf = path.join(os.tmpdir(), `sec-${Date.now()}.pdf`);
  fs.writeFileSync(pdf, "%PDF-1.4\n%%EOF\n");
  await page.getByLabel("File").setInputFiles(pdf);
  await page.getByLabel("Title").fill("Private transcript");
  await page.getByRole("button", { name: "Upload document" }).click();
  docHref = (await page
    .getByRole("link", { name: "Private transcript", exact: true })
    .getAttribute("href"))!;
  expect(docHref).toMatch(/^\/api\/documents\/[0-9a-f-]{36}\/download$/);
});

test("user B cannot open user A's application or document by changing the URL", async ({
  page,
  request,
}) => {
  // User B is the suite's shared student, a different account from the owner.
  await signInShared(page, "attacker");
  await page.goto(appUrl);
  await expect(page.getByText("We couldn’t find that page")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Checklist");
  const dl = await page.request.get(docHref, { maxRedirects: 0 });
  expect([403, 404]).toContain(dl.status());
  // Forged signature for a real document id is rejected.
  const forged = await page.request.get(
    `${docHref}?exp=${Math.floor(Date.now() / 1000) + 60}&sig=forged`,
    { maxRedirects: 0 },
  );
  expect(forged.status()).toBe(403);
  // Anonymous requests are rejected outright.
  const anon = await request.get(docHref, { maxRedirects: 0 });
  expect(anon.status()).toBe(401);
});

test("admin area is denied to regular users and available to granted admins", async ({ page }) => {
  const email = await signUp(page, "maybe-admin");
  await page.goto("/admin");
  await expect(page.getByText("You don’t have access to this page")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Review queue");
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["tsx", "scripts/admin/grant-role.ts", email],
    { stdio: "pipe", shell: process.platform === "win32" },
  );
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Data administration" })).toBeVisible();
  await page.goto("/admin/changes");
  await expect(page.getByText(/pending change\(s\)/)).toBeVisible();
  await signOut(page);
  await page.goto("/admin");
  await expect(page).toHaveURL(/sign-in/);
});

test("calendar export requires a session", async ({ request }) => {
  const res = await request.get("/api/deadlines/calendar");
  expect(res.status()).toBe(401);
});
