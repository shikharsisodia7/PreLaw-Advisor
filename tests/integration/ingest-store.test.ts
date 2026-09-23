import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  admissionsStatistics,
  authUser,
  candidateChanges,
  manualOverrides,
  recordRevisions,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { applyRecord, finishRun, startRun } from "@/ingest/store";
import { lsatChecks } from "@/ingest/validate";
import { createSchool } from "./helpers";

let schoolId: string;

beforeAll(async () => {
  schoolId = (await createSchool()).id;
});
afterAll(async () => {
  await getPool().end();
});

const stat = (lsat50: number) => ({
  applications: 800,
  offers: 400,
  lsat25: 150,
  lsat50,
  lsat75: 158,
  gpa50: 3.5,
});

describe("change-detecting upsert", () => {
  it("inserts verified rows, then detects unchanged and changed values with history", async () => {
    const db = getDb();
    const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
    const key = { lawSchoolId: schoolId, reportYear: 2025, cohort: "all" };
    const base = {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key,
      lawSchoolId: schoolId,
      snapshotId: null,
    };
    const first = await applyRecord(ctx, {
      ...base,
      values: stat(154),
      checks: lsatChecks(150, 154, 158),
    });
    expect(first.action).toBe("inserted");
    const row = (
      await db.select().from(admissionsStatistics).where(eq(admissionsStatistics.id, first.id!))
    )[0]!;
    expect(row.verificationStatus).toBe("verified");
    expect(
      (await applyRecord(ctx, { ...base, values: stat(154), checks: lsatChecks(150, 154, 158) }))
        .action,
    ).toBe("unchanged");
    expect(
      (await applyRecord(ctx, { ...base, values: stat(155), checks: lsatChecks(150, 155, 158) }))
        .action,
    ).toBe("updated");
    const changed = (
      await db.select().from(admissionsStatistics).where(eq(admissionsStatistics.id, first.id!))
    )[0]!;
    expect(changed.lsat50).toBe(155);
    const revs = await db
      .select()
      .from(recordRevisions)
      .where(eq(recordRevisions.entityId, first.id!));
    expect(revs.map((r) => r.field).sort()).toEqual(["__created__", "lsat50"]);
    const cand = await db
      .select()
      .from(candidateChanges)
      .where(and(eq(candidateChanges.field, "lsat50"), eq(candidateChanges.lawSchoolId, schoolId)));
    expect(cand[0]).toMatchObject({ status: "auto_approved", oldValue: 154, newValue: 155 });
    await finishRun(ctx, {});
  });

  it("never writes a failing new record to the canonical table", async () => {
    const db = getDb();
    const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
    const key = { lawSchoolId: schoolId, reportYear: 2021, cohort: "all" };
    const res = await applyRecord(ctx, {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key,
      values: { lsat25: 8, lsat50: 8, lsat75: 8 },
      lawSchoolId: schoolId,
      snapshotId: null,
      checks: lsatChecks(8, 8, 8),
    });
    expect(res.action).toBe("pending");
    expect(
      await db
        .select()
        .from(admissionsStatistics)
        .where(
          and(
            eq(admissionsStatistics.lawSchoolId, schoolId),
            eq(admissionsStatistics.reportYear, 2021),
          ),
        ),
    ).toHaveLength(0);
    const pending = await db
      .select()
      .from(candidateChanges)
      .where(
        and(eq(candidateChanges.lawSchoolId, schoolId), eq(candidateChanges.field, "__record__")),
      );
    expect(pending[0]).toMatchObject({ status: "pending", validationPassed: false });
    await finishRun(ctx, {});
  });

  it("keeps a failing change pending and leaves the verified value in place", async () => {
    const db = getDb();
    const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
    const key = { lawSchoolId: schoolId, reportYear: 2025, cohort: "all" };
    const res = await applyRecord(ctx, {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key,
      values: { ...stat(200), lsat75: 158 },
      lawSchoolId: schoolId,
      snapshotId: null,
      checks: lsatChecks(150, 200, 158),
    });
    expect(res.action).toBe("pending");
    const row = (
      await db
        .select()
        .from(admissionsStatistics)
        .where(
          and(
            eq(admissionsStatistics.lawSchoolId, schoolId),
            eq(admissionsStatistics.reportYear, 2025),
          ),
        )
    )[0]!;
    expect(row.lsat50).toBe(155);
    await finishRun(ctx, {});
  });

  it("respects manual overrides that forbid automatic replacement", async () => {
    const db = getDb();
    const row = (
      await db
        .select()
        .from(admissionsStatistics)
        .where(
          and(
            eq(admissionsStatistics.lawSchoolId, schoolId),
            eq(admissionsStatistics.reportYear, 2025),
          ),
        )
    )[0]!;
    const [admin] = await db
      .insert(authUser)
      .values({ id: `admin-${row.id}`, name: "Admin", email: `admin-${row.id}@example.test` })
      .returning();
    await db.insert(manualOverrides).values({
      lawSchoolId: schoolId,
      entityTable: "admissions_statistics",
      entityId: row.id,
      field: "offers",
      previousValue: 400,
      newValue: 410,
      reason: "Corrected per school",
      sourceUrl: "https://example.edu",
      allowAutoReplace: false,
      adminId: admin!.id,
    });
    await db
      .update(admissionsStatistics)
      .set({ offers: 410 })
      .where(eq(admissionsStatistics.id, row.id));
    const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
    const res = await applyRecord(ctx, {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key: { lawSchoolId: schoolId, reportYear: 2025, cohort: "all" },
      values: { ...stat(155) },
      lawSchoolId: schoolId,
      snapshotId: null,
      checks: lsatChecks(150, 155, 158),
    });
    expect(res.action).toBe("pending");
    const after = (
      await db.select().from(admissionsStatistics).where(eq(admissionsStatistics.id, row.id))
    )[0]!;
    expect(after.offers).toBe(410);
    await finishRun(ctx, {});
  });
});

describe("review queue hygiene", () => {
  const failing = (lsat50: number) => ({
    values: stat(lsat50),
    // 25th > 50th: fails the ordering rule, so the record is queued instead of inserted.
    checks: lsatChecks(160, lsat50, 158),
  });

  it("keeps one open item per record, respects rejections, and closes items that later pass", async () => {
    const db = getDb();
    const school = (await createSchool()).id;
    const key = { lawSchoolId: school, reportYear: 2019, cohort: "all" };
    const base = {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key,
      lawSchoolId: school,
      snapshotId: null,
    };
    const open = () =>
      db
        .select()
        .from(candidateChanges)
        .where(
          and(eq(candidateChanges.lawSchoolId, school), eq(candidateChanges.status, "pending")),
        );

    const run1 = await startRun(db, "aba509", {}, { log: () => undefined });
    expect((await applyRecord(run1, { ...base, ...failing(155) })).action).toBe("pending");
    await finishRun(run1);
    const run2 = await startRun(db, "aba509", {}, { log: () => undefined });
    await applyRecord(run2, { ...base, ...failing(155) });
    await finishRun(run2);
    const afterRerun = await open();
    expect(afterRerun).toHaveLength(1);

    // An administrator rejects it; the same value is not queued again on the next refresh.
    await db
      .update(candidateChanges)
      .set({ status: "rejected" })
      .where(eq(candidateChanges.id, afterRerun[0]!.id));
    const run3 = await startRun(db, "aba509", {}, { log: () => undefined });
    await applyRecord(run3, { ...base, ...failing(155) });
    await finishRun(run3);
    expect(await open()).toHaveLength(0);

    // A different failing value is new evidence and is queued.
    const run4 = await startRun(db, "aba509", {}, { log: () => undefined });
    await applyRecord(run4, { ...base, ...failing(156) });
    await finishRun(run4);
    expect(await open()).toHaveLength(1);

    // Once the source publishes a valid record, it is inserted and the open item closes.
    const run5 = await startRun(db, "aba509", {}, { log: () => undefined });
    expect(
      (await applyRecord(run5, { ...base, values: stat(154), checks: lsatChecks(150, 154, 158) }))
        .action,
    ).toBe("inserted");
    await finishRun(run5);
    expect(await open()).toHaveLength(0);
  });
});
