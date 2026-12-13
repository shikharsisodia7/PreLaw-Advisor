import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SCHOOL, SCHOOL_2, signInShared } from "./helpers";

/**
 * Automated accessibility checks (WCAG 2.1 A and AA rules) on every kind of page. Automated
 * rules find a subset of problems: contrast, names, roles, labels, landmarks and structure.
 */
async function audit(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n` +
      v.nodes
        .slice(0, 4)
        .map((n) => `    ${n.target.join(" ")} — ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`)
        .join("\n"),
  );
  expect(found, `${url}\n${found.join("\n")}`).toEqual([]);
}

const PUBLIC = [
  "/",
  "/schools",
  "/schools?area=immigration-law",
  "/report",
  "/schools?area=intellectual-property&programKind=clinic",
  "/schools?tuitionMax=60000&acceptsTest=gre&rolling=1",
  `/schools/${SCHOOL}`,
  `/schools/${SCHOOL}?tab=admissions`,
  `/schools/${SCHOOL}?tab=requirements`,
  `/schools/${SCHOOL}?tab=costs`,
  `/schools/${SCHOOL}?tab=outcomes`,
  `/schools/${SCHOOL}?tab=bar`,
  `/schools/${SCHOOL}?tab=programs`,
  `/schools/${SCHOOL}?tab=areas`,
  `/schools/${SCHOOL}?tab=sources`,
  "/world",
  "/world?q=kenya",
  "/world/kenya",
  "/areas-of-law",
  "/areas-of-law/immigration-law",
  "/degrees",
  "/undergraduate-majors",
  "/planner",
  "/costs-and-outcomes",
  "/admissions-guide",
  `/compare?schools=${SCHOOL},${SCHOOL_2}`,
  "/methodology",
  "/about",
  "/privacy",
  "/terms",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/definitely-not-a-page",
  "/lsat-guide",
  "/careers",
  "/careers?requiresJd=no",
  "/careers/administrative-law-judge",
  "/careers/compare?c=administrative-law-judge,accredited-immigration-representative",
  "/careers/pathways",
  "/experience",
  "/bar-admission",
  "/bar-admission/CA",
];

for (const url of PUBLIC) {
  test(`accessible: ${url}`, async ({ page }) => {
    await audit(page, url);
  });
}

test("accessible in dark mode", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("pla-theme", "dark"));
  await page.emulateMedia({ colorScheme: "dark" });
  for (const url of ["/", "/schools", `/schools/${SCHOOL}`, "/areas-of-law/immigration-law"])
    await audit(page, url);
});

test("accessible: signed-in workspace", async ({ page }) => {
  test.setTimeout(180_000);
  await signInShared(page, "a11y");
  for (const url of [
    "/profile",
    "/dashboard",
    "/saved",
    "/applications",
    "/essays",
    "/recommenders",
    "/deadlines",
    "/documents",
    "/costs",
    "/advisor",
    "/settings",
    `/schools/${SCHOOL}?tab=application`,
    "/lsat",
    "/lsat/scores",
    "/lsat/analytics",
    "/lsat/journal",
    "/lsat/study",
    "/lsat/target",
    "/lsat/schools",
    "/lsat/gre",
    "/lsat/report",
    "/saved-opportunities",
    "/experience/suggest",
    "/finances",
    "/finances/new",
    "/bar-planning",
    "/interviews",
    "/advising",
    "/advising/sharing",
    "/advising/appointments",
    "/advising/events",
    "/advising/resources",
  ])
    await audit(page, url);
});
