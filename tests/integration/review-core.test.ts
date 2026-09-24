import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { adminAuditLog, admissionsStatistics, candidateChanges } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { applyRecord, finishRun, startRun } from "@/ingest/store";
import { lsatChecks } from "@/ingest/validate";
import { approveCandidate, rejectCandidate } from "@/server/review-core";
import { createSchool } from "./helpers";

afterAll(async () => {
  await getPool().end();
});

const reviewer = { userId: null, label: "Test reviewer (delegated)" };

async function queueFailingRecord(reportYear: number) {
  const db = getDb();
  const school = (await createSchool()).id;
  const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
  await applyRecord(ctx, {
    table: admissionsStatistics,
    tableName: "admissions_statistics",
    key: { lawSchoolId: school, reportYear, cohort: "all" },
    lawSchoolId: school,
    snapshotId: null,
    values: { applications: 800, offers: 400, lsat25: 160, lsat50: 155, lsat75: 158 },
    checks: lsatChecks(160, 155, 158),
  });
  await finishRun(ctx);
  const [c] = await db
    .select()
    .from(candidateChanges)
    .where(eq(candidateChanges.lawSchoolId, school));
  return { school, candidate: c! };
}

describe("review core (shared by the admin console and the review CLI)", () => {
  it("approves a queued record, publishes it verified, and audits the named reviewer", async () => {
    const db = getDb();
    const { school, candidate } = await queueFailingRecord(2018);
    const res = await approveCandidate(db, candidate.id, "Checked against the source", reviewer);
    expect(res.ok).toBe(true);
    const [row] = await db
      .select()
      .from(admissionsStatistics)
      .where(eq(admissionsStatistics.lawSchoolId, school));
    expect(row!.verificationStatus).toBe("verified");
    const [after] = await db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.id, candidate.id));
    expect(after!.status).toBe("approved");
    expect(after!.reviewNote).toContain("Test reviewer (delegated)");
    const audit = await db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.entityId, candidate.id));
    expect(audit[0]!.details).toMatchObject({ reviewer: "Test reviewer (delegated)" });
    // A decided item cannot be decided again.
    expect((await rejectCandidate(db, candidate.id, "late", reviewer)).ok).toBe(false);
  });

  it("requires a reason to reject and leaves the canonical table untouched", async () => {
    const db = getDb();
    const { school, candidate } = await queueFailingRecord(2019);
    expect((await rejectCandidate(db, candidate.id, "  ", reviewer)).ok).toBe(false);
    expect((await rejectCandidate(db, candidate.id, "Impossible values", reviewer)).ok).toBe(true);
    const rows = await db
      .select()
      .from(admissionsStatistics)
      .where(eq(admissionsStatistics.lawSchoolId, school));
    expect(rows).toHaveLength(0);
  });
});
