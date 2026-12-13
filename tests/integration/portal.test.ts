import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  admissionsDecisions,
  advisingAppointments,
  advisingNotes,
  advisingRelationships,
  advisorProfiles,
  applicantInstitutions,
  applications,
  candidateChanges,
  notificationPreferences,
  recommendationTracking,
  recommenders,
  savedSchools,
  userDocuments,
  userEssays,
  essayVersions,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage } from "@/ingest/store";
import { createSchool, createUser, ensureTestCycle } from "./helpers";

// The session is the only identity source for server actions; tests control it here.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", () => ({
  getSessionUser: async () => session.current,
  requireUser: async () => session.current,
}));

const { chooseEnrollment, clearEnrollment } = await import("@/server/actions/applications");
const { setLetterSchoolStatus } = await import("@/server/actions/workspace");
const { saveNotificationPreferences } = await import("@/server/actions/notifications");
const { addInstitution, setTranscriptStatus, deleteInstitution } =
  await import("@/server/actions/institutions");
const { updateDocument } = await import("@/server/actions/documents");
const { allNotificationsFor, notificationsFor } = await import("@/server/notifications");
const { calendarEntriesFor } = await import("@/server/calendar");
const { essayWithVersion } = await import("@/server/essays");

const TODAY = "2026-12-10";
type U = Awaited<ReturnType<typeof createUser>>;
let A: U;
let B: U;
let advisor: U;
let appA: string;
let appA2: string;
let recA: string;
let essayA: string;
let docA: string;
let schoolSlug: string;

const as = (u: U | null) => {
  session.current = u;
};

async function rejects(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return dbErrorMessage(e);
  }
  throw new Error("expected the database to reject this");
}

beforeAll(async () => {
  A = await createUser("portal-a");
  B = await createUser("portal-b");
  advisor = await createUser("portal-advisor");
  const school = await createSchool();
  const school2 = await createSchool();
  schoolSlug = school.slug;
  const cycle = await ensureTestCycle();
  const cycleId =
    cycle?.id ??
    (
      await getDb().execute<{ id: string }>(
        sql`select id from admissions_cycles where label = '2026-2027'`,
      )
    ).rows[0]!.id;

  await withUserScope(A.id, async (tx) => {
    const [a1] = await tx
      .insert(applications)
      .values({ userId: A.id, lawSchoolId: school.id, cycleId, status: "submitted" })
      .returning();
    const [a2] = await tx
      .insert(applications)
      .values({ userId: A.id, lawSchoolId: school2.id, cycleId, status: "admitted" })
      .returning();
    appA = a1!.id;
    appA2 = a2!.id;
    await tx
      .insert(savedSchools)
      .values({ userId: A.id, lawSchoolId: school.id, status: "submitted" });
    await tx.insert(admissionsDecisions).values({
      userId: A.id,
      applicationId: appA2,
      outcome: "admitted",
      depositDeadline: "2026-12-15",
    });
    const [r] = await tx
      .insert(recommenders)
      .values({
        userId: A.id,
        name: "Prof. Calendar",
        status: "requested",
        followUpOn: "2026-12-12",
      })
      .returning();
    recA = r!.id;
    await tx
      .insert(recommendationTracking)
      .values({ userId: A.id, recommenderId: recA, applicationId: appA, assigned: true });
    const [e] = await tx
      .insert(userEssays)
      .values({ userId: A.id, title: "Statement", kind: "personal_statement" })
      .returning();
    essayA = e!.id;
    await tx.insert(essayVersions).values([
      {
        userId: A.id,
        essayId: essayA,
        versionNumber: 1,
        content: "First",
        wordCount: 1,
        characterCount: 5,
      },
      {
        userId: A.id,
        essayId: essayA,
        versionNumber: 2,
        content: "Second draft",
        wordCount: 2,
        characterCount: 12,
      },
    ]);
    const [d] = await tx
      .insert(userDocuments)
      .values({
        userId: A.id,
        kind: "resume",
        title: "Résumé",
        originalFileName: "resume.pdf",
        mimeType: "application/pdf",
        byteSize: 10,
        sha256: "x".repeat(64),
        storageKey: `test/${A.id}/resume.pdf`,
      })
      .returning();
    docA = d!.id;
  });

  // Advisor side, written with the owner connection (fixtures only).
  await getDb()
    .insert(advisorProfiles)
    .values({
      userId: advisor.id,
      role: "peer_advisor",
      displayName: "Advisor Kim",
      inviteCode: `PORTAL${Math.floor(Math.random() * 1e6)}`,
    });
  await getDb()
    .insert(advisingRelationships)
    .values({ studentId: A.id, advisorId: advisor.id, status: "active" });
  await getDb()
    .insert(advisingNotes)
    .values([
      {
        advisorId: advisor.id,
        studentId: A.id,
        body: "Your statement's second paragraph is strong.",
        visibility: "shared_with_student",
        updatedAt: new Date("2026-12-08T18:00:00Z"),
      },
      {
        advisorId: advisor.id,
        studentId: A.id,
        body: "Private advisor note",
        visibility: "advisor_only",
        updatedAt: new Date("2026-12-08T18:00:00Z"),
      },
    ]);
  await getDb()
    .insert(advisingAppointments)
    .values({
      studentId: A.id,
      advisorId: advisor.id,
      topic: "Personal statement review",
      status: "confirmed",
      scheduledStart: new Date("2026-12-14T23:00:00Z"),
      scheduledEnd: new Date("2026-12-14T23:30:00Z"),
      timeZone: "America/Los_Angeles",
    });
  // A verified data change at the saved school, made after it was saved.
  await getDb()
    .insert(candidateChanges)
    .values({
      lawSchoolId: school.id,
      entityTable: "application_deadlines",
      entityKey: { school: school.slug },
      field: "deadline_date",
      newValue: "2027-02-01",
      validationPassed: true,
      status: "approved",
      reviewedAt: new Date(Date.now() + 1000),
    });
});

afterAll(async () => {
  await getPool().end();
});

describe("notifications", () => {
  it("derives deposits, advisor feedback, appointments and school data changes", async () => {
    // School data changes are filtered by "since you saved it" and the last 30 days of now.
    const today = new Date().toISOString().slice(0, 10);
    const n = await allNotificationsFor(A.id, TODAY);
    const kinds = new Set(n.map((x) => x.kind));
    expect(kinds).toContain("deposit_deadline");
    expect(kinds).toContain("advisor_feedback");
    expect(kinds).toContain("appointment");
    expect(kinds).toContain("letter_follow_up");
    const feedback = n.filter((x) => x.kind === "advisor_feedback");
    expect(feedback).toHaveLength(1);
    expect(feedback[0]!.title).toBe("Feedback from Advisor Kim");
    expect(feedback[0]!.detail).not.toContain("Private advisor note");
    const appt = n.find((x) => x.kind === "appointment")!;
    // 23:00 UTC on Dec 14 is 3 PM in Los Angeles: still Dec 14 locally.
    expect(appt.date).toBe("2026-12-14");
    const current = await allNotificationsFor(A.id, today);
    expect(current.some((x) => x.kind === "school_data_change")).toBe(true);
  });

  it("applies per-category preferences and validates them", async () => {
    as(A);
    expect((await saveNotificationPreferences({ muted: ["recommenders", "advising"] })).ok).toBe(
      true,
    );
    const shown = await notificationsFor(A.id, TODAY);
    expect(shown.some((x) => x.kind === "letter_follow_up")).toBe(false);
    expect(shown.some((x) => x.kind === "advisor_feedback")).toBe(false);
    expect(shown.some((x) => x.kind === "deposit_deadline")).toBe(true);
    expect((await saveNotificationPreferences({ muted: ["nope"] })).ok).toBe(false);
    expect((await saveNotificationPreferences({ muted: [] })).ok).toBe(true);
    expect((await notificationsFor(A.id, TODAY)).some((x) => x.kind === "letter_follow_up")).toBe(
      true,
    );
    as(null);
    expect((await saveNotificationPreferences({ muted: [] })).ok).toBe(false);
  });

  it("keeps preferences private and constrained in the database", async () => {
    as(A);
    await saveNotificationPreferences({ muted: ["lsat"] });
    const seenByB = await withUserScope(B.id, (tx) => tx.select().from(notificationPreferences));
    expect(seenByB).toHaveLength(0);
    expect(
      await rejects(
        withUserScope(B.id, (tx) =>
          tx.insert(notificationPreferences).values({ userId: A.id, mutedCategories: [] }),
        ),
      ),
    ).toMatch(/row-level security/i);
    expect(
      await rejects(
        withUserScope(B.id, (tx) =>
          tx.insert(notificationPreferences).values({ userId: B.id, mutedCategories: ["spam"] }),
        ),
      ),
    ).toMatch(/notification_preferences_categories/);
    await saveNotificationPreferences({ muted: [] });
  });

  it("shows another student nothing", async () => {
    expect(await allNotificationsFor(B.id, TODAY)).toHaveLength(0);
  });
});

describe("calendar", () => {
  it("collects every dated record, with appointments in their own zone", async () => {
    const entries = await calendarEntriesFor(A.id);
    const byKind = (k: string) => entries.filter((e) => e.kind === k);
    expect(byKind("follow_up")[0]!.title).toBe("Follow up with Prof. Calendar");
    expect(byKind("deposit")[0]!.date).toBe("2026-12-15");
    const appt = byKind("appointment")[0]!;
    expect(appt.date).toBe("2026-12-14");
    expect(appt.start).toBe("2026-12-14T23:00:00Z");
    expect(appt.timeLabel).toMatch(/3:00 PM PST – 3:30 PM PST/);
  });

  it("shows another student nothing", async () => {
    expect(await calendarEntriesFor(B.id)).toHaveLength(0);
  });
});

describe("enrollment decision", () => {
  it("only an admitted application can be chosen, and only one at a time", async () => {
    as(A);
    const notAdmitted = await chooseEnrollment(appA);
    expect(notAdmitted.ok).toBe(false);
    expect((await chooseEnrollment(appA2)).ok).toBe(true);
    const [row] = await withUserScope(A.id, (tx) =>
      tx.select().from(applications).where(eq(applications.id, appA2)),
    );
    expect(row!.status).toBe("attending");
    expect((await clearEnrollment(appA2)).ok).toBe(true);
    const [back] = await withUserScope(A.id, (tx) =>
      tx.select().from(applications).where(eq(applications.id, appA2)),
    );
    expect(back!.status).toBe("admitted");
  });

  it("another student cannot choose or clear it", async () => {
    as(B);
    expect((await chooseEnrollment(appA2)).ok).toBe(false);
    expect((await clearEnrollment(appA2)).ok).toBe(false);
  });
});

describe("letters by school", () => {
  it("records per-school letter status for an assigned letter only", async () => {
    as(A);
    expect(
      (
        await setLetterSchoolStatus({
          recommenderId: recA,
          applicationId: appA,
          schoolStatus: "assigned_in_lsac",
        })
      ).ok,
    ).toBe(true);
    // Not assigned to the second school.
    expect(
      (
        await setLetterSchoolStatus({
          recommenderId: recA,
          applicationId: appA2,
          schoolStatus: "received",
        })
      ).ok,
    ).toBe(false);
    const [t] = await withUserScope(A.id, (tx) => tx.select().from(recommendationTracking));
    expect(t!.schoolStatus).toBe("assigned_in_lsac");
    as(B);
    expect(
      (
        await setLetterSchoolStatus({
          recommenderId: recA,
          applicationId: appA,
          schoolStatus: "received",
        })
      ).ok,
    ).toBe(false);
  });

  it("rejects an unknown status in the database", async () => {
    expect(
      await rejects(
        withUserScope(A.id, (tx) =>
          tx
            .update(recommendationTracking)
            .set({ schoolStatus: "bogus" as "received" })
            .where(eq(recommendationTracking.recommenderId, recA)),
        ),
      ),
    ).toMatch(/recommendation_tracking_school_status/);
  });
});

describe("institutions attended", () => {
  it("adds, updates and removes institutions privately", async () => {
    as(A);
    expect(
      (
        await addInstitution({
          name: "Foothill College",
          endDate: "2020-01-01",
          startDate: "2021-01-01",
        })
      ).ok,
    ).toBe(false);
    expect((await addInstitution({ name: "Foothill College", degree: "Transfer credit" })).ok).toBe(
      true,
    );
    const [row] = await withUserScope(A.id, (tx) => tx.select().from(applicantInstitutions));
    expect(row!.transcriptStatus).toBe("not_requested");
    expect((await setTranscriptStatus({ id: row!.id, status: "received_by_lsac" })).ok).toBe(true);
    expect(await withUserScope(B.id, (tx) => tx.select().from(applicantInstitutions))).toHaveLength(
      0,
    );
    as(B);
    expect((await setTranscriptStatus({ id: row!.id, status: "requested" })).ok).toBe(false);
    await deleteInstitution(row!.id);
    expect(await withUserScope(A.id, (tx) => tx.select().from(applicantInstitutions))).toHaveLength(
      1,
    );
    as(A);
    await deleteInstitution(row!.id);
    expect(await withUserScope(A.id, (tx) => tx.select().from(applicantInstitutions))).toHaveLength(
      0,
    );
  });
});

describe("documents and essays", () => {
  it("relinks a document only to the owner's own application", async () => {
    as(A);
    expect(
      (await updateDocument({ id: docA, title: "Résumé v2", kind: "resume", applicationId: appA }))
        .ok,
    ).toBe(true);
    const [doc] = await withUserScope(A.id, (tx) =>
      tx.select().from(userDocuments).where(eq(userDocuments.id, docA)),
    );
    expect(doc!.title).toBe("Résumé v2");
    expect(doc!.applicationId).toBe(appA);
    as(B);
    expect(
      (await updateDocument({ id: docA, title: "Taken", kind: "other", applicationId: "" })).ok,
    ).toBe(false);
    const [still] = await withUserScope(A.id, (tx) =>
      tx.select().from(userDocuments).where(eq(userDocuments.id, docA)),
    );
    expect(still!.title).toBe("Résumé v2");
  });

  it("loads an essay version for print or export only for its owner", async () => {
    const latest = await essayWithVersion(A.id, essayA, null);
    expect(latest!.version!.versionNumber).toBe(2);
    expect(latest!.versionCount).toBe(2);
    expect((await essayWithVersion(A.id, essayA, 1))!.version!.content).toBe("First");
    expect((await essayWithVersion(A.id, essayA, 9))!.version).toBeNull();
    expect(await essayWithVersion(B.id, essayA, null)).toBeNull();
  });
});

describe("saved school changes", () => {
  it("ignores changes made before the school was saved", async () => {
    // The fixture change is newer than the save; an older one must not appear.
    const [school] = await getDb()
      .execute<{ id: string }>(sql`select id from law_schools where slug = ${schoolSlug}`)
      .then((r) => r.rows);
    await getDb()
      .insert(candidateChanges)
      .values({
        lawSchoolId: school!.id,
        entityTable: "tuition_costs",
        entityKey: { school: schoolSlug },
        field: "amount",
        newValue: 1,
        validationPassed: true,
        status: "approved",
        reviewedAt: new Date(Date.now() - 86_400_000),
      });
    const today = new Date().toISOString().slice(0, 10);
    const n = await allNotificationsFor(A.id, today);
    const changes = n.filter((x) => x.kind === "school_data_change");
    expect(changes.some((x) => x.detail.startsWith("Deadlines"))).toBe(true);
    expect(changes.some((x) => x.detail.startsWith("Tuition"))).toBe(false);
  });
});
