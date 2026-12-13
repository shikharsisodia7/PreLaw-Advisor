import { expect, test } from "@playwright/test";
import { auditDark, useDark } from "./dark";
import { SCHOOL, signInShared } from "./helpers";

/**
 * Dark mode on a representative page of every kind: public research pages and the signed-in
 * workspace (the admin screens are checked in admin-pilot.spec.ts, which already has an admin
 * account). See `auditDark` for what each page must pass.
 */
const PUBLIC = [
  "/",
  "/schools",
  `/schools/${SCHOOL}`,
  `/schools/${SCHOOL}?tab=admissions`,
  `/schools/${SCHOOL}?tab=costs`,
  `/schools/${SCHOOL}?tab=outcomes`,
  `/schools/${SCHOOL}?tab=bar`,
  `/schools/${SCHOOL}?tab=sources`,
  "/areas-of-law",
  "/areas-of-law/immigration-law",
  "/careers/administrative-law-judge",
  "/bar-admission/CA",
  "/experience",
  "/resources",
  "/world",
  "/sign-in",
  "/definitely-not-a-page",
];

for (const url of PUBLIC) {
  test(`dark mode: ${url}`, async ({ page }) => {
    await useDark(page);
    await auditDark(page, url);
  });
}

test("dark mode: signed-in workspace", async ({ page }) => {
  test.setTimeout(240_000);
  await useDark(page);
  await signInShared(page, "dark-mode");
  // A saved scenario with a school renders the published-outcomes panel, whose markup once
  // caused a hydration mismatch that reset the theme.
  await page.goto("/finances/new");
  await page.locator("#prefill").selectOption({ label: "Santa Clara University Law School" });
  await page.getByRole("button", { name: "Prefill" }).click();
  await expect(page).toHaveURL(/prefill=/);
  await page.getByRole("button", { name: "Save scenario" }).click();
  await expect(page).toHaveURL(/\/finances\/[0-9a-f-]{36}/);
  const scenario = new URL(page.url()).pathname;
  for (const url of [
    "/dashboard",
    "/applications",
    "/deadlines",
    "/essays",
    "/lsat",
    "/lsat/analytics",
    "/finances",
    scenario,
    "/costs",
    "/bar-planning",
    "/activities",
    "/activities/resume",
    "/advising",
    "/settings",
  ])
    await auditDark(page, url);
});
