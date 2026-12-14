import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { applicationDeadlines, candidateChanges, essayPrompts } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { finishRun, startRun } from "@/ingest/store";
import { proposeFromPages } from "@/ingest/jobs/admissions";
import { extractAdmissions } from "@/ingest/admissions/extract";
import { createSchool, ensureTestCycle } from "./helpers";

afterAll(async () => {
  await getPool().end();
});

const CYCLE = { label: "2026-2027", entryYear: 2027, startsOn: "2026-08-01", endsOn: "2027-07-31" };

function page(text: string) {
  return {
    url: "https://law.fixture-u.edu/jd/apply/",
    html: text,
    snapshotId: null,
    findings: extractAdmissions(text),
    mentionsCycle: true,
  };
}

async function cycleId() {
  await ensureTestCycle(CYCLE.label);
  const c = await getDb().query.admissionsCycles.findFirst({
    where: (t, { eq: e }) => e(t.label, CYCLE.label),
  });
  return c!.id;
}

async function pendingRecords(schoolId: string, table: string) {
  return getDb()
    .select()
    .from(candidateChanges)
    .where(
      and(
        eq(candidateChanges.lawSchoolId, schoolId),
        eq(candidateChanges.entityTable, table),
        eq(candidateChanges.field, "__record__"),
        eq(candidateChanges.status, "pending"),
      ),
    );
}

describe("a crawl does not propose a record the school already has under another name", () => {
  it("matches an existing deadline and essay instead of queueing near-copies", async () => {
    const db = getDb();
    const s = await createSchool();
    const cid = await cycleId();
    await db.insert(applicationDeadlines).values({
      lawSchoolId: s.id,
      cycleId: cid,
      kind: "priority",
      label: "Priority application deadline (fall 2027)",
      deadlineDate: "2027-03-01",
      verificationStatus: "verified",
    });
    await db.insert(essayPrompts).values([
      {
        lawSchoolId: s.id,
        cycleId: cid,
        kind: "optional",
        title: "Optional essays",
        requirement: "optional",
        verificationStatus: "verified",
      },
      {
        lawSchoolId: s.id,
        cycleId: cid,
        kind: "personal_statement",
        title: "Personal statement (required)",
        requirement: "required",
        verificationStatus: "verified",
      },
    ]);

    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    await proposeFromPages(
      ctx,
      s.id,
      cid,
      [
        page(
          "J.D. Admissions for Fall 2027 (2026-2027 cycle).\n" +
            "The priority application deadline for Fall 2027 is March 1, 2027.\n" +
            "Optional Essay: applicants may submit an optional essay of up to two pages.\n" +
            "The personal statement should be no more than two pages.",
        ),
      ],
      CYCLE,
    );
    await finishRun(ctx);

    // The crawler's own wording ("Priority deadline", "Optional statement") does not start a
    // second record; at most it proposes field changes to the one already published.
    expect(await pendingRecords(s.id, "application_deadlines")).toHaveLength(0);
    expect(await pendingRecords(s.id, "essay_prompts")).toHaveLength(0);
    const deadlines = await db
      .select()
      .from(applicationDeadlines)
      .where(eq(applicationDeadlines.lawSchoolId, s.id));
    expect(deadlines.map((d) => d.label)).toEqual(["Priority application deadline (fall 2027)"]);
    const essays = await db.select().from(essayPrompts).where(eq(essayPrompts.lawSchoolId, s.id));
    expect(essays.map((e) => e.title).sort()).toEqual([
      "Optional essays",
      "Personal statement (required)",
    ]);
  });

  it("still proposes a deadline on a new date", async () => {
    const db = getDb();
    const s = await createSchool();
    const cid = await cycleId();
    await db.insert(applicationDeadlines).values({
      lawSchoolId: s.id,
      cycleId: cid,
      kind: "priority",
      label: "Priority application deadline",
      deadlineDate: "2027-02-01",
      verificationStatus: "verified",
    });
    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    await proposeFromPages(
      ctx,
      s.id,
      cid,
      [page("The priority application deadline for Fall 2027 is March 1, 2027.")],
      CYCLE,
    );
    await finishRun(ctx);
    const pending = await pendingRecords(s.id, "application_deadlines");
    expect(pending).toHaveLength(1);
    expect(pending[0]!.newValue).toMatchObject({ deadlineDate: "2027-03-01" });
  });
});
