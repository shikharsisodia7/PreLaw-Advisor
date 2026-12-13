import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { admissionsStatistics, candidateChanges, lawSchools } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { applyRecord, finishRun, startRun } from "@/ingest/store";
import { lsatChecks } from "@/ingest/validate";
import { approveCandidate, rejectCandidate } from "@/server/review-core";
import { exportDecisions } from "@/server/review-replay";
import { replayDecisions } from "@/server/review-replay-apply";
import { createSchool } from "./helpers";

afterAll(async () => {
  await getPool().end();
});

const label = `Replay test reviewer ${Date.now()}`;
const reviewer = { userId: null, label };

/** Queue an admissions record that fails validation (LSAT percentiles out of order). */
async function queue(school: string, reportYear: number) {
  const db = getDb();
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
    .where(and(eq(candidateChanges.lawSchoolId, school), eq(candidateChanges.status, "pending")));
  return c!;
}

describe("review decisions exported by natural key and replayed", () => {
  it("exports a reviewer's decisions without database ids and replays them safely", async () => {
    const db = getDb();
    const school = await createSchool();
    const since = new Date(Date.now() - 60_000).toISOString();
    const approved = await queue(school.id, 2015);
    expect((await approveCandidate(db, approved.id, "Read on the 509 report", reviewer)).ok).toBe(
      true,
    );
    const rejected = await queue(school.id, 2016);
    expect((await rejectCandidate(db, rejected.id, "Could not confirm", reviewer)).ok).toBe(true);

    const file = await exportDecisions(db, { reviewer: label, since });
    expect(file.decisions).toHaveLength(2);
    const text = JSON.stringify(file.decisions);
    expect(text).not.toContain(school.id);
    expect(file.decisions[0]!.key).toMatchObject({
      lawSchoolId: { $school: school.slug },
      reportYear: 2015,
    });

    // On a database that already has the outcome, nothing changes.
    const again = await replayDecisions(db, file, { reviewer: label, refetch: false });
    expect(again.tally).toEqual({ already_published: 1, nothing_pending: 1 });

    // A pending candidate with the reviewed key and value is decided as the reviewer decided.
    const pending = await queue(school.id, 2017);
    const decision = {
      ...file.decisions[0]!,
      key: { ...file.decisions[0]!.key, reportYear: 2017 },
    };
    const res = await replayDecisions(
      db,
      { ...file, decisions: [decision], states: [] },
      { reviewer: label, refetch: false },
    );
    expect(res.tally).toEqual({ approved: 1 });
    const [after] = await db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.id, pending.id));
    expect(after!.status).toBe("approved");
    expect(after!.reviewNote).toContain(label);
  });

  it("finds the pending candidate for a school's own field, which is keyed by the school's id", async () => {
    const db = getDb();
    const school = await createSchool();
    const since = new Date(Date.now() - 60_000).toISOString();
    const url = `https://law.example.edu/${school.slug}`;
    const proposeUrl = async () => {
      const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
      await applyRecord(ctx, {
        table: lawSchools,
        tableName: "law_schools",
        key: { id: school.id },
        lawSchoolId: school.id,
        snapshotId: null,
        provenance: false,
        values: { websiteUrl: url },
        checks: [{ rule: "needs_review", passed: false, message: "held for review" }],
      });
      await finishRun(ctx);
      const [c] = await db
        .select()
        .from(candidateChanges)
        .where(
          and(
            eq(candidateChanges.lawSchoolId, school.id),
            eq(candidateChanges.field, "websiteUrl"),
            eq(candidateChanges.status, "pending"),
          ),
        );
      return c!;
    };

    const first = await proposeUrl();
    expect((await approveCandidate(db, first.id, "Read on the school's site", reviewer)).ok).toBe(
      true,
    );
    const file = await exportDecisions(db, { reviewer: label, since });
    const decision = file.decisions.find((d) => d.table === "law_schools")!;
    expect(decision.key).toEqual({ id: { $school: school.slug } });

    // The same value is proposed again on another copy: the replay must find that candidate.
    await db.update(lawSchools).set({ websiteUrl: null }).where(eq(lawSchools.id, school.id));
    const pending = await proposeUrl();
    const res = await replayDecisions(
      db,
      { ...file, decisions: [decision], states: [] },
      { reviewer: label, refetch: false },
    );
    expect(res.tally).toEqual({ approved: 1 });
    const [after] = await db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.id, pending.id));
    expect(after!.status).toBe("approved");
  });
});
