import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  candidateChanges,
  enrollmentDemographics,
  ingestionJobRequests,
  issueReports,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage, startRun, applyRecord, finishRun, flush } from "@/ingest/store";
import { approveCandidate } from "@/server/review-core";
import { createSchool, createUser } from "./helpers";

async function rejects(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected rejection").not.toBeNull();
  expect(dbErrorMessage(err)).toMatch(re);
}

describe("issue reports", () => {
  it("are invisible to user-scoped sessions, even the reporter's own", async () => {
    const u = await createUser("reporter");
    const school = await createSchool();
    await getDb().insert(issueReports).values({
      category: "incorrect_statistic",
      description: "Median LSAT looks off by one.",
      lawSchoolId: school.id,
      reporterUserId: u.id,
    });
    await rejects(
      withUserScope(u.id, (tx) => tx.select().from(issueReports)),
      /permission denied/i,
    );
  });

  it("enforce categories, statuses and description length in the database", async () => {
    const db = getDb();
    await rejects(
      db.insert(issueReports).values({
        category: "nonsense" as "other",
        description: "x".repeat(20),
      }),
      /issue_reports_category/,
    );
    await rejects(
      db.insert(issueReports).values({ category: "other", description: "" }),
      /issue_reports_description_len/,
    );
    const [r] = await db
      .insert(issueReports)
      .values({ category: "website_bug", description: "Compare page button does nothing." })
      .returning();
    expect(r!.status).toBe("new");
    expect(r!.number).toBeGreaterThan(0);
    await rejects(
      db
        .update(issueReports)
        .set({ status: "done" as "resolved" })
        .where(eq(issueReports.id, r!.id)),
      /issue_reports_status/,
    );
  });
});

describe("data job requests", () => {
  it("accept only known jobs and are not readable by user sessions", async () => {
    const u = await createUser("jobs");
    await rejects(
      getDb()
        .insert(ingestionJobRequests)
        .values({ job: "rm -rf" as "verify" }),
      /ingestion_job_requests_job/,
    );
    await getDb().insert(ingestionJobRequests).values({ job: "verify" });
    await rejects(
      withUserScope(u.id, (tx) => tx.select().from(ingestionJobRequests)),
      /permission denied/i,
    );
  });
});

describe("enrollment demographics through the change-detecting store", () => {
  it("publishes a valid record, sends an inconsistent one to review, and review can approve it", async () => {
    const db = getDb();
    const school = await createSchool();
    const ctx = await startRun(db, "aba509", {});
    await applyRecord(ctx, {
      table: enrollmentDemographics,
      tableName: "enrollment_demographics",
      snapshotId: null,
      key: { lawSchoolId: school.id, reportYear: 2025, group: "total" },
      values: {
        total: 300,
        men: 140,
        women: 158,
        anotherGender: 1,
        genderNotReported: 1,
        jd1: 100,
        jdDegreesAwarded: 95,
      },
      lawSchoolId: school.id,
      checks: [{ rule: "ok", passed: true }],
    });
    await applyRecord(ctx, {
      table: enrollmentDemographics,
      tableName: "enrollment_demographics",
      snapshotId: null,
      key: { lawSchoolId: school.id, reportYear: 2025, group: "asian" },
      values: {
        total: 400,
        men: 1,
        women: 1,
        anotherGender: 0,
        genderNotReported: 0,
        jd1: 1,
        jdDegreesAwarded: 0,
      },
      lawSchoolId: school.id,
      checks: [{ rule: "demographics_group_le_total", passed: false, message: "400 > 300" }],
    });
    await flush(ctx);
    await finishRun(ctx, {});
    const published = await db
      .select()
      .from(enrollmentDemographics)
      .where(eq(enrollmentDemographics.lawSchoolId, school.id));
    expect(published.map((r) => r.group)).toEqual(["total"]);
    expect(published[0]!.verificationStatus).toBe("verified");

    const [pending] = await db
      .select()
      .from(candidateChanges)
      .where(
        sql`${candidateChanges.lawSchoolId} = ${school.id} and ${candidateChanges.entityTable} = 'enrollment_demographics' and ${candidateChanges.status} = 'pending'`,
      );
    expect(pending?.field).toBe("__record__");
    const res = await approveCandidate(db, pending!.id, "Checked against the 509 PDF", {
      userId: null,
      label: "integration test",
    });
    expect(res.ok).toBe(true);
    const after = await db
      .select({ group: enrollmentDemographics.group })
      .from(enrollmentDemographics)
      .where(eq(enrollmentDemographics.lawSchoolId, school.id));
    expect(after.map((r) => r.group).sort()).toEqual(["asian", "total"]);
  });
});
