import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
}

export const PASSWORD = "Correct-Horse-9-Battery";

/** Sign up through the real form. Local/CI runs have no email provider, so verification is not required. */
export async function signUp(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  await page.goto("/sign-up");
  await page.locator("#name").fill(`E2E ${tag}`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("#confirm").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/profile/);
  return email;
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

/**
 * Sign in as the suite's shared student (created in global-setup). Use it in tests that only
 * need some signed-in user and do not depend on an empty account. Falls back to a new sign-up
 * when there is no shared account (for example against a deployed E2E_BASE_URL).
 */
export async function signInShared(page: Page, tag: string) {
  const email = process.env.E2E_SHARED_EMAIL;
  if (!email) return signUp(page, tag);
  const saved = process.env.E2E_SHARED_COOKIES;
  if (saved) {
    // Reuse the session from global-setup; fall back to the sign-in form if it was not accepted.
    if (!page.url().startsWith("http")) await page.goto("/");
    const url = new URL(page.url());
    await page.context().addCookies(
      (JSON.parse(saved) as string[]).map((pair) => {
        const i = pair.indexOf("=");
        return { name: pair.slice(0, i), value: pair.slice(i + 1), url: url.origin };
      }),
    );
    await page.goto("/settings");
    if (!/\/sign-in/.test(page.url())) return email;
  }
  await signIn(page, email);
  return email;
}

export async function signOut(page: Page) {
  await page.context().clearCookies();
}

/** A school slug known to have complete ABA data. */
export const SCHOOL = "santa-clara-university-law-school";
export const SCHOOL_2 = "university-of-california-berkeley-school-of-law";

/**
 * The report form drops submissions sent sooner than `MIN_FILL_MS` (2.5 s) after the page
 * rendered. Move its hidden start time back, as if the reader had taken that long, so a test
 * does not wait in real time.
 */
export async function backdateFormStart(page: Page, ms = 5000) {
  await page.locator('input[name="startedAt"]').evaluate((el, by) => {
    const input = el as HTMLInputElement;
    input.value = String(Number(input.value) - by);
  }, ms);
}
