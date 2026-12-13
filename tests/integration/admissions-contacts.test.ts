import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { candidateChanges, lawSchools, recordRevisions } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { finishRun, startRun } from "@/ingest/store";
import { proposeAdmissionsEmail, proposeFinancialAidPage } from "@/ingest/jobs/admissions";
import { approveCandidate, rejectCandidate } from "@/server/review-core";
import { createSchool } from "./helpers";

afterAll(async () => {
  await getPool().end();
});

const reviewer = { userId: null, label: "Test reviewer (delegated)" };
const SITE = "https://law.fixture-u.edu/";

async function schoolWithSite() {
  const s = await createSchool();
  await getDb().update(lawSchools).set({ websiteUrl: SITE }).where(eq(lawSchools.id, s.id));
  return { id: s.id, name: s.name, website: SITE };
}

const admissionsPage = {
  url: "https://law.fixture-u.edu/admissions/",
  snapshotId: null,
  html: `<p>Questions? Contact the Office of Admissions at
    <a href="mailto:lawadmissions@fixture-u.edu">lawadmissions@fixture-u.edu</a>.</p>`,
};
const aidPage = {
  url: "https://law.fixture-u.edu/financial-aid/",
  snapshotId: null,
  html: `<title>Financial Aid | Fixture Law</title><h1>Financial Aid</h1>`,
};

async function pendingFor(schoolId: string) {
  return getDb()
    .select()
    .from(candidateChanges)
    .where(and(eq(candidateChanges.lawSchoolId, schoolId), eq(candidateChanges.status, "pending")));
}

describe("admissions email and financial-aid page go to review", () => {
  it("queues both as pending candidates and publishes nothing until approved", async () => {
    const db = getDb();
    const s = await schoolWithSite();
    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    expect(await proposeAdmissionsEmail(ctx, s, [admissionsPage])).toBe(1);
    expect(await proposeFinancialAidPage(ctx, s, aidPage)).toBe(1);
    await finishRun(ctx);

    const [row] = await db.select().from(lawSchools).where(eq(lawSchools.id, s.id));
    expect(row!.admissionsEmail).toBeNull();
    expect(row!.financialAidUrl).toBeNull();

    const pending = await pendingFor(s.id);
    expect(pending.map((c) => c.field).sort()).toEqual(["admissionsEmail", "financialAidUrl"]);
    const email = pending.find((c) => c.field === "admissionsEmail")!;
    expect(email.entityTable).toBe("law_schools");
    expect(email.newValue).toBe("lawadmissions@fixture-u.edu");
    expect(email.validationPassed).toBe(false);
    expect(email.validationErrors.join(" ")).toMatch(/crawled_value_requires_admin_review/);
    expect(email.evidenceExcerpt).toMatch(/Office of Admissions/);
    const aid = pending.find((c) => c.field === "financialAidUrl")!;
    expect(aid.newValue).toBe(aidPage.url);
    expect(aid.evidenceExcerpt).toMatch(/Financial Aid \| Fixture Law/);

    // Approval publishes the value with a revision a profile can cite.
    expect((await approveCandidate(db, email.id, "Read on the page", reviewer)).ok).toBe(true);
    const [after] = await db.select().from(lawSchools).where(eq(lawSchools.id, s.id));
    expect(after!.admissionsEmail).toBe("lawadmissions@fixture-u.edu");
    expect(after!.financialAidUrl).toBeNull();
    const revs = await db
      .select()
      .from(recordRevisions)
      .where(and(eq(recordRevisions.entityId, s.id), eq(recordRevisions.field, "admissionsEmail")));
    expect(revs).toHaveLength(1);

    // The same value read again is unchanged: no new review item.
    const again = await startRun(db, "admissions", {}, { log: () => undefined });
    expect(await proposeAdmissionsEmail(again, s, [admissionsPage])).toBe(0);
    await finishRun(again);
    expect((await pendingFor(s.id)).map((c) => c.field)).toEqual(["financialAidUrl"]);
  });

  it("does not re-queue a rejected value, and proposes nothing that fails the rules", async () => {
    const db = getDb();
    const s = await schoolWithSite();
    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    await proposeFinancialAidPage(ctx, s, aidPage);
    const [aid] = await pendingFor(s.id);
    expect((await rejectCandidate(db, aid!.id, "Not the J.D. aid page", reviewer)).ok).toBe(true);
    await proposeFinancialAidPage(ctx, s, aidPage);
    // An address on another domain that the page does not name as the admissions contact.
    expect(
      await proposeAdmissionsEmail(ctx, s, [
        {
          url: "https://law.fixture-u.edu/admissions/",
          snapshotId: null,
          html: `<p>Follow us: admissions@socialsite.com</p>`,
        },
      ]),
    ).toBe(0);
    // A page that is not a financial-aid page.
    expect(
      await proposeFinancialAidPage(ctx, s, {
        url: "https://law.fixture-u.edu/apply/",
        snapshotId: null,
        html: `<title>Apply | Fixture Law</title>`,
      }),
    ).toBe(0);
    await finishRun(ctx);
    expect(await pendingFor(s.id)).toHaveLength(0);
  });
});
