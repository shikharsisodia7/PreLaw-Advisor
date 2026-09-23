import { expect, type Page } from "@playwright/test";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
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

export async function signOut(page: Page) {
  await page.context().clearCookies();
}

/** A school slug known to have complete ABA data. */
export const SCHOOL = "santa-clara-university-law-school";
export const SCHOOL_2 = "university-of-california-berkeley-school-of-law";
