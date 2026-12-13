import pg from "pg";
import { expect, test, type Page } from "@playwright/test";
import { loadEnv } from "../../scripts/lib/load-env";
import { SCHOOL, SCHOOL_2 } from "./helpers";

/** A row of the compare table, by its measure label. */
const compareRow = (page: Page, label: string | RegExp) =>
  page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label }) });

test("every compare figure carries its own source and year", async ({ page }) => {
  await page.goto(`/compare?schools=${SCHOOL},${SCHOOL_2}`);
  for (const label of [
    /^LSAT 25/,
    /^Acceptance rate$/,
    /^Resident tuition \(FT\)$/,
    /^Graduates$/,
  ]) {
    const cells = compareRow(page, label).getByRole("cell");
    await expect(cells).toHaveCount(2);
    for (const cell of await cells.all()) {
      const text = (await cell.innerText()).trim();
      if (/^Not reported/.test(text)) continue;
      await expect(cell.getByText(/^Source · (\d{4}|\d{4}-\d{4}|read \d{4})$/)).toBeVisible();
    }
  }
  // Opening one citation names the document and links to it.
  const lsat = compareRow(page, /^LSAT 25/)
    .getByRole("cell")
    .first();
  await lsat.getByText(/^Source · /).click();
  await expect(lsat.getByText("Covers")).toBeVisible();
  await expect(lsat.getByRole("link", { name: /Open official source/ })).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  // "Not reported" is never cited, and the old pointer to the profile for sources is gone.
  await expect(page.locator("main")).not.toContainText("open a school’s profile for the source");
});

test("compare citations stay readable at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/compare?schools=${SCHOOL},${SCHOOL_2}`);
  const cite = compareRow(page, /^LSAT 25/)
    .getByRole("cell")
    .first()
    .getByText(/^Source · /);
  await expect(cite).toBeVisible();
  // The citation sits on one short line inside its cell.
  const box = (await cite.boundingBox())!;
  expect(box.height).toBeLessThan(28);
  // The page itself never scrolls sideways; only the table's own wrapper does.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the profile's contact section shows the admissions email and aid page or Not reported", async ({
  page,
}) => {
  await page.goto(`/schools/${SCHOOL}`);
  const contact = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Contact", exact: true }),
  });
  await expect(contact).toBeVisible();
  for (const label of ["Admissions email", "Financial aid page"]) {
    const value = contact.locator("dt", { hasText: label }).locator("xpath=following-sibling::dd");
    const text = (await value.innerText()).trim();
    if (/^Not reported/.test(text)) continue;
    await expect(value.getByText(/^Source · [A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toBeVisible();
  }
});

/** A school whose reviewed admissions email and aid page are published, from the local DB. */
async function schoolWithContacts(): Promise<{
  slug: string;
  email: string;
  aid: string;
} | null> {
  if (process.env.E2E_BASE_URL) return null;
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url || !/localhost|127\.0\.0\.1/.test(url)) return null;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const r = await client.query<{ slug: string; email: string; aid: string }>(`
      select s.slug, s.admissions_email as email, s.financial_aid_url as aid from law_schools s
      where s.admissions_email is not null and s.financial_aid_url is not null
        and exists (select 1 from record_revisions r where r.entity_table = 'law_schools'
          and r.entity_id = s.id::text and r.field = 'admissionsEmail' and r.snapshot_id is not null)
        and exists (select 1 from record_revisions r where r.entity_table = 'law_schools'
          and r.entity_id = s.id::text and r.field = 'financialAidUrl' and r.snapshot_id is not null)
      order by s.slug limit 1`);
    return r.rows[0] ?? null;
  } finally {
    await client.end();
  }
}

test("a reviewed admissions email and aid page are shown with source and date", async ({
  page,
}) => {
  const school = await schoolWithContacts();
  test.skip(!school, "No school with reviewed contact details in this database");
  await page.goto(`/schools/${school!.slug}`);
  const email = page.getByTestId("contact-admissions-email");
  await expect(email.getByRole("link", { name: school!.email })).toHaveAttribute(
    "href",
    `mailto:${school!.email}`,
  );
  await expect(email.getByText(/^Source · [A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toBeVisible();
  const aid = page.getByTestId("contact-financial-aid");
  await expect(aid.getByRole("link", { name: /Official financial aid page/ })).toHaveAttribute(
    "href",
    school!.aid,
  );
  await aid.getByText(/^Source · /).click();
  await expect(aid.getByText("Retrieved")).toBeVisible();
  await expect(aid.getByText(/Verified ·/)).toBeVisible();
});
