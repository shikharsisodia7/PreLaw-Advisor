import { expect, test } from "@playwright/test";
import { SCHOOL } from "./helpers";

test("a filter says how many schools it left out for having no reported value", async ({
  page,
}) => {
  // Schools that publish only a per-credit rate have no annual tuition to compare.
  await page.goto("/schools?tuitionMax=60000");
  const note = page.getByText("Not shown because nothing is reported for a filter you set");
  await expect(note).toBeVisible();
  await expect(
    page.getByText(/\d+ schools? with no reported annual resident tuition/),
  ).toBeVisible();
  await expect(page.getByText(/has not failed the filter/)).toBeVisible();
});

test("a place name read as a filter can be searched as words instead", async ({ page }) => {
  await page.goto("/schools?q=washington");
  await expect(page.getByText("We read your search as these filters:")).toBeVisible();
  await page.getByRole("link", { name: "Search for these words in school names instead" }).click();
  await expect(page).toHaveURL(/nl=0/);
  await expect(page.getByText("We read your search as these filters:")).toHaveCount(0);
  // Relevance order: a school named for the words comes first.
  const first = page.locator("table tbody tr").first().locator("th a");
  await expect(first).toContainText(/Washington/);
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("relevance");
});

test("deadline, test and fee filters are offered with the cycle they cover", async ({ page }) => {
  await page.goto("/schools?acceptsTest=gre&rolling=1&feeMax=0");
  await expect(page.getByRole("link", { name: /Accepts the GRE/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Rolling admission/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /No application fee/ })).toBeVisible();
});

test("faculty, transfer and enrollment-share filters name the report year they read", async ({
  page,
}) => {
  await page.goto("/schools?facultyMin=1&transfersInMin=0&demoGroup=women&demoPctMin=1");
  const chips = page.getByRole("group", { name: "Applied filters" });
  await expect(chips.getByRole("link", { name: /Full-time faculty ≥ 1/ })).toBeVisible();
  await expect(chips.getByRole("link", { name: /Transfers in ≥ 0/ })).toBeVisible();
  const share = chips.getByRole("link", { name: /Women % of J\.D\. students ≥ 1/ });
  await expect(share).toBeVisible();
  await expect(page.getByTestId("student-body-years")).toContainText(
    /ABA Standard 509 report: transfers in, \d{4}(–\d{4})? \(\d+ schools?\); enrollment by group, \d{4}/,
  );
  await expect(page.getByTestId("student-body-years")).toContainText(/full-time faculty, \d{4}/);
  await expect(page.locator("#f-demoGroup")).toHaveValue("women");

  // Removing the share chip removes the group with it.
  await share.click();
  await expect(page).not.toHaveURL(/demoGroup|demoPctMin/);
  await expect(page).toHaveURL(/facultyMin=1/);

  // An older people-of-color link still applies.
  await page.goto("/schools?pocPctMin=10");
  await expect(
    page.getByRole("link", { name: /People of color % of J\.D\. students ≥ 10/ }),
  ).toBeVisible();
});

test("comparing a teach-out school explains absence instead of failing", async ({ page }) => {
  await page.goto("/schools?status=aba_teach_out");
  const link = page.locator("table tbody tr th a").first();
  test.skip((await link.count()) === 0, "No teach-out school in this dataset");
  const slug = (await link.getAttribute("href"))!.split("/").pop();
  const res = await page.goto(`/compare?schools=${SCHOOL},${slug}`);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("table")).toContainText("Transfers in");
  await expect(page.getByRole("table")).toContainText("test policy (verified)");
  await page.goto(`/schools/${slug}`);
  await expect(page.getByText("What this status means")).toBeVisible();
});

test("school identity sources do not show an Unknown status", async ({ page }) => {
  await page.goto(`/schools/${SCHOOL}`);
  const details = page.locator("#facts-h").locator("xpath=..").locator("details").first();
  await details.locator("summary").click();
  await expect(details).toContainText("Organization");
  await expect(details).toContainText("Retrieved");
  await expect(details).not.toContainText("Unknown");
});
