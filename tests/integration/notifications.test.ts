import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  applicantActivities,
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  recommenders,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage } from "@/ingest/store";
import { calendarEntriesFor } from "@/server/calendar";
import { notificationsFor } from "@/server/notifications";
import { dashboardExtras } from "@/server/workspace-queries";
import { createSchool, createUser, ensureTestCycle } from "./helpers";

const TODAY = "2026-12-10";
let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  A = await createUser("notify-a");
  B = await createUser("notify-b");
  const school = await createSchool();
  const cycle = await ensureTestCycle();
  const cycleId =
    cycle?.id ??
    (
      await getDb().execute<{ id: string }>(
        sql`select id from admissions_cycles where label = '2026-2027'`,
      )
    ).rows[0]!.id;
  await withUserScope(A.id, async (tx) => {
    const [app] = await tx
      .insert(applications)
      .values({ userId: A.id, lawSchoolId: school.id, cycleId })
      .returning();
    await tx.insert(applicationChecklistItems).values([
      {
        userId: A.id,
        applicationId: app!.id,
        source: "custom",
        title: "Overdue item",
        dueDate: "2026-12-01",
      },
      {
        userId: A.id,
        applicationId: app!.id,
        source: "custom",
        title: "Soon item",
        dueDate: "2026-12-15",
      },
      {
        userId: A.id,
        applicationId: app!.id,
        source: "custom",
        title: "Done item",
        dueDate: "2026-12-02",
        status: "complete",
      },
      {
        userId: A.id,
        applicationId: app!.id,
        source: "custom",
        title: "Far item",
        dueDate: "2027-03-01",
      },
    ]);
    await tx.insert(recommenders).values([
      { userId: A.id, name: "Prof. Late", status: "requested", targetDate: "2026-12-05" },
      { userId: A.id, name: "Dr. Check", status: "requested", followUpOn: "2026-12-08" },
      {
        userId: A.id,
        name: "Ms. Done",
        status: "submitted",
        followUpOn: "2026-12-08",
        targetDate: "2026-12-01",
      },
    ]);
  });
});

afterAll(async () => {
  await getPool().end();
});

describe("notification center", () => {
  it("derives overdue and upcoming notices only from open records", async () => {
    const n = await notificationsFor(A.id, TODAY);
    const titles = n.map((x) => x.title);
    expect(titles).toContain("Overdue item");
    expect(titles).toContain("Soon item");
    expect(titles).toContain("Letter from Prof. Late");
    expect(titles).toContain("Follow up with Dr. Check");
    expect(titles).not.toContain("Done item");
    expect(titles).not.toContain("Far item");
    expect(titles.some((t) => t.includes("Ms. Done"))).toBe(false);
    // Overdue notices sort first.
    expect(n[0]!.urgent).toBe(true);
    expect(n.find((x) => x.title === "Soon item")!.urgent).toBe(false);
    expect(n.find((x) => x.title === "Follow up with Dr. Check")!.urgent).toBe(true);
  });

  it("never shows one student's notices to another", async () => {
    expect(await notificationsFor(B.id, TODAY)).toHaveLength(0);
  });
});

describe("planned LSAT dates", () => {
  // A scheduled practice test is part of a study plan, not a test registration: it must never
  // appear as "Planned LSAT" in notifications, the calendar or the dashboard.
  let C: Awaited<ReturnType<typeof createUser>>;
  beforeAll(async () => {
    C = await createUser("notify-lsat");
    await withUserScope(C.id, (tx) =>
      tx.insert(applicantTestScores).values([
        {
          userId: C.id,
          test: "lsat",
          attemptKind: "practice",
          attemptStatus: "scheduled",
          isPlanned: true,
          testFormat: "current",
          testDate: "2026-12-14",
        },
        {
          userId: C.id,
          test: "lsat",
          attemptKind: "official",
          attemptStatus: "scheduled",
          isPlanned: true,
          testFormat: "current",
          testDate: "2026-12-20",
        },
      ]),
    );
  });

  it("lists only the official registration in notifications", async () => {
    const n = (await notificationsFor(C.id, TODAY)).filter((x) => x.kind === "lsat_test");
    expect(n.map((x) => x.date)).toEqual(["2026-12-20"]);
  });

  it("lists only the official registration on the calendar", async () => {
    const e = (await calendarEntriesFor(C.id)).filter((x) => x.kind === "lsat");
    expect(e.map((x) => x.date)).toEqual(["2026-12-20"]);
  });

  it("uses only the official registration as the dashboard's next test", async () => {
    const x = await dashboardExtras(C.id, TODAY);
    expect(x.lsat.plannedDate).toBe("2026-12-20");
  });
});

describe("goals, follow-up and activities columns", () => {
  it("limits goals to 2,000 characters", async () => {
    let err: unknown = null;
    try {
      await withUserScope(A.id, (tx) =>
        tx.insert(applicantProfiles).values({ userId: A.id, goals: "x".repeat(2001) }),
      );
    } catch (e) {
      err = e;
    }
    expect(dbErrorMessage(err)).toMatch(/profile_goals_len/);
  });

  it("keeps the activity hours within a week", async () => {
    let err: unknown = null;
    try {
      await withUserScope(A.id, (tx) =>
        tx
          .insert(applicantActivities)
          .values({ userId: A.id, category: "employment", title: "Too much", hoursPerWeek: "200" }),
      );
    } catch (e) {
      err = e;
    }
    expect(err).not.toBeNull();
  });
});
