import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import {
  adminAuditLog,
  advisingAppointments,
  advisingEvents,
  advisingInvitations,
  advisingRelationships,
  advisorProfiles,
  advisorSharingEvents,
  advisorSharingGrants,
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  essayVersions,
  savedSchools,
  userDeadlines,
  userDocumentBlobs,
  userDocuments,
  userEssays,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage } from "@/ingest/store";
import { INVALID_LINK_MESSAGE } from "@/lib/advising/invitations";
import { hashInvitationToken } from "@/lib/advising/invitation-token";
import { createSchool, createUser, ensureTestCycle } from "./helpers";

// The session is the only identity source for server actions and the download route.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { and: andFn, eq: eqFn } = await import("drizzle-orm");
  const isAdminUser = async (id: string) =>
    (
      await db()
        .select()
        .from(roles)
        .where(andFn(eqFn(roles.userId, id), eqFn(roles.role, "admin")))
    ).length > 0;
  return {
    getSessionUser: async () => session.current,
    assertAdmin: async () => {
      if (!session.current || !(await isAdminUser(session.current.id)))
        throw new Error("Not authorized");
      return session.current;
    },
    checkAdmin: async () =>
      session.current && (await isAdminUser(session.current.id))
        ? { ok: true, user: session.current }
        : { ok: false, reason: session.current ? "forbidden" : "unauthenticated" },
    requireUser: async () => session.current,
  };
});

const actions = await import("@/server/actions/advising");
const loaders = await import("@/server/advising");
const { GET: download } = await import("@/app/api/documents/[id]/download/route");

type U = Awaited<ReturnType<typeof createUser>>;
let student: U, student2: U, advisorA: U, advisorB: U, facAdmin: U, admin: U, outsider: U;
let essay1: string, essay2: string, doc1: string, doc2: string;
let schoolId: string, cycleId: string;

async function rejectsWith(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the operation to be rejected").not.toBeNull();
  expect(dbErrorMessage(err)).toMatch(re);
}
const as = (u: U | null) => {
  session.current = u;
};
const okRes = (r: { ok: boolean; error?: string }) => {
  expect(r.error ?? "").toBe("");
  expect(r.ok).toBe(true);
};
async function profileOf(u: U) {
  return (await getDb().select().from(advisorProfiles).where(eq(advisorProfiles.userId, u.id)))[0];
}
async function relationship(studentId: string, advisorId: string, status?: string) {
  const rows = await getDb()
    .select()
    .from(advisingRelationships)
    .where(
      and(
        eq(advisingRelationships.studentId, studentId),
        eq(advisingRelationships.advisorId, advisorId),
      ),
    );
  return rows.filter((r) => !status || r.status === status);
}
/** Every student-owned row the advisor can read for `studentId`, per table. */
async function visibleTo(viewer: U, studentId: string) {
  return withUserScope(viewer.id, async (tx) => ({
    profile: (
      await tx.select().from(applicantProfiles).where(eq(applicantProfiles.userId, studentId))
    ).length,
    scores: (
      await tx.select().from(applicantTestScores).where(eq(applicantTestScores.userId, studentId))
    ).length,
    saved: (await tx.select().from(savedSchools).where(eq(savedSchools.userId, studentId))).length,
    apps: (await tx.select().from(applications).where(eq(applications.userId, studentId))).length,
    checklist: (
      await tx
        .select()
        .from(applicationChecklistItems)
        .where(eq(applicationChecklistItems.userId, studentId))
    ).length,
    deadlines: (await tx.select().from(userDeadlines).where(eq(userDeadlines.userId, studentId)))
      .length,
    essays: (
      await tx
        .select({ id: userEssays.id })
        .from(userEssays)
        .where(eq(userEssays.userId, studentId))
    ).map((r) => r.id),
    versions: (
      await tx
        .select({ e: essayVersions.essayId })
        .from(essayVersions)
        .where(eq(essayVersions.userId, studentId))
    ).map((r) => r.e),
    docs: (
      await tx
        .select({ id: userDocuments.id })
        .from(userDocuments)
        .where(eq(userDocuments.userId, studentId))
    ).map((r) => r.id),
    blobs: (
      await tx
        .select({ id: userDocumentBlobs.documentId })
        .from(userDocumentBlobs)
        .where(eq(userDocumentBlobs.userId, studentId))
    ).map((r) => r.id),
  }));
}
const NOTHING = {
  profile: 0,
  scores: 0,
  saved: 0,
  apps: 0,
  checklist: 0,
  deadlines: 0,
  essays: [],
  versions: [],
  docs: [],
  blobs: [],
};

async function seedStudentData(u: U, official: number | null, opts: { docs?: boolean } = {}) {
  return withUserScope(u.id, async (tx) => {
    await tx
      .insert(applicantProfiles)
      .values({ userId: u.id, fullName: `${u.name} Full`, casGpa: 3.7 });
    if (official !== null)
      await tx.insert(applicantTestScores).values({
        userId: u.id,
        test: "lsat",
        lsatScore: official,
        attemptKind: "official",
        testDate: "2026-09-12",
      });
    await tx.insert(applicantTestScores).values({
      userId: u.id,
      test: "lsat",
      lsatScore: 175,
      attemptKind: "practice",
      testDate: "2026-08-01",
    });
    await tx.insert(savedSchools).values({ userId: u.id, lawSchoolId: schoolId });
    const [app] = await tx
      .insert(applications)
      .values({ userId: u.id, lawSchoolId: schoolId, cycleId, status: "submitted" })
      .returning();
    await tx.insert(applicationChecklistItems).values({
      userId: u.id,
      applicationId: app!.id,
      source: "custom",
      title: "Transcripts",
      status: "complete",
    });
    await tx
      .insert(userDeadlines)
      .values({ userId: u.id, kind: "final", title: "Seat deposit", dueDate: "2027-04-15" });
    const [e1] = await tx
      .insert(userEssays)
      .values({
        userId: u.id,
        title: "Personal statement",
        kind: "personal_statement",
        status: "drafting",
      })
      .returning();
    const [e2] = await tx
      .insert(userEssays)
      .values({ userId: u.id, title: "Diversity statement", kind: "diversity" })
      .returning();
    for (const [n, content] of [
      [1, "First draft."],
      [2, "Second, better draft."],
    ] as const)
      await tx.insert(essayVersions).values({
        userId: u.id,
        essayId: e1!.id,
        versionNumber: n,
        content,
        wordCount: content.split(" ").length,
        characterCount: content.length,
      });
    await tx.insert(essayVersions).values({
      userId: u.id,
      essayId: e2!.id,
      versionNumber: 1,
      content: "Private diversity draft.",
      wordCount: 3,
      characterCount: 24,
    });
    const ids: string[] = [];
    if (opts.docs)
      for (const title of ["Resume", "Transcript"]) {
        const [d] = await tx
          .insert(userDocuments)
          .values({
            userId: u.id,
            kind: title === "Resume" ? "resume" : "transcript_unofficial",
            title,
            originalFileName: `${title.toLowerCase()}.pdf`,
            mimeType: "application/pdf",
            byteSize: 9,
            sha256: "x",
            storageKey: `adv-${u.id}-${title}`,
          })
          .returning();
        await tx
          .insert(userDocumentBlobs)
          .values({ documentId: d!.id, userId: u.id, content: Buffer.from(`%PDF-${title}`) });
        ids.push(d!.id);
      }
    return { essay1: e1!.id, essay2: e2!.id, docs: ids };
  });
}

async function downloadAs(u: U, docId: string, query = "") {
  as(u);
  const res = await download(
    new NextRequest(`http://localhost/api/documents/${docId}/download${query}`),
    {
      params: Promise.resolve({ id: docId }),
    },
  );
  return res;
}

beforeAll(async () => {
  student = await createUser("adv-student");
  student2 = await createUser("adv-student2");
  advisorA = await createUser("adv-advisor-a");
  advisorB = await createUser("adv-advisor-b");
  facAdmin = await createUser("adv-facadmin");
  admin = await createUser("adv-admin");
  outsider = await createUser("adv-outsider");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin" });
  schoolId = (await createSchool()).id;
  const c = await ensureTestCycle();
  cycleId =
    c?.id ??
    (
      await getDb().execute<{ id: string }>(
        sql`select id from admissions_cycles where label = '2026-2027'`,
      )
    ).rows[0]!.id;
  const seeded = await seedStudentData(student, 163, { docs: true });
  essay1 = seeded.essay1;
  essay2 = seeded.essay2;
  doc1 = seeded.docs[0]!;
  doc2 = seeded.docs[1]!;
});
beforeEach(() => as(null));
afterAll(async () => {
  await getPool().end();
});

describe("role enforcement", () => {
  it("only a platform admin grants advisor roles, and it is audited", async () => {
    as(outsider);
    const denied = await actions.grantAdvisorRole({
      email: outsider.email,
      role: "faculty_administrator",
      displayName: "Self granted",
    });
    expect(denied.ok).toBe(false);
    expect(await profileOf(outsider)).toBeUndefined();

    as(admin);
    okRes(
      await actions.grantAdvisorRole({
        email: advisorA.email,
        role: "peer_advisor",
        displayName: "Advisor A",
        institution: "Test University",
      }),
    );
    okRes(
      await actions.grantAdvisorRole({
        email: advisorB.email,
        role: "faculty_advisor",
        displayName: "Advisor B",
        institution: "Other College",
      }),
    );
    okRes(
      await actions.grantAdvisorRole({
        email: facAdmin.email,
        role: "faculty_administrator",
        displayName: "Dean F",
        institution: "Test University",
      }),
    );
    const a = await profileOf(advisorA);
    expect(a?.status).toBe("active");
    expect(a?.grantedBy).toBe(admin.id);
    expect(a?.inviteCode).toMatch(/^[A-Z0-9]{8,16}$/);
    const log = await getDb()
      .select()
      .from(adminAuditLog)
      .where(
        and(
          eq(adminAuditLog.entityId, advisorA.id),
          eq(adminAuditLog.action, "advisor_role_granted"),
        ),
      );
    expect(log).toHaveLength(1);
    expect(log[0]!.adminId).toBe(admin.id);
  });

  it("a user cannot self-grant or escalate an advisor role through the database", async () => {
    await rejectsWith(
      withUserScope(outsider.id, (tx) =>
        tx.insert(advisorProfiles).values({
          userId: outsider.id,
          role: "faculty_administrator",
          displayName: "x",
          inviteCode: "SELFGRANT1",
        }),
      ),
      /permission denied/i,
    );
    // An advisor may edit display columns only: never role, status, invite code or institution.
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx
          .update(advisorProfiles)
          .set({ role: "faculty_administrator" })
          .where(eq(advisorProfiles.userId, advisorA.id)),
      ),
      /permission denied/i,
    );
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx
          .update(advisorProfiles)
          .set({ institution: "Other College" })
          .where(eq(advisorProfiles.userId, advisorA.id)),
      ),
      /permission denied/i,
    );
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx
          .update(advisorProfiles)
          .set({ status: "active" })
          .where(eq(advisorProfiles.userId, advisorB.id)),
      ),
      /permission denied/i,
    );
    as(advisorA);
    okRes(
      await actions.saveAdvisorProfile({
        displayName: "Advisor A",
        title: "Prelaw advisor",
        bio: null,
        contactEmail: "a@example.test",
        acceptingStudents: true,
        listedInDirectory: true,
      }),
    );
    expect((await profileOf(advisorA))?.role).toBe("peer_advisor");
  });

  it("a non-advisor cannot use portal actions or create events/resources", async () => {
    as(outsider);
    const start = "2030-01-10T10:00";
    expect(
      (
        await actions.saveEvent({
          title: "Fake",
          kind: "workshop",
          startsAt: start,
          timeZone: "America/Los_Angeles",
          audience: "public",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await actions.saveResource({
          title: "Fake",
          kind: "link",
          audience: "public",
          published: true,
        })
      ).ok,
    ).toBe(false);
    expect(
      (await actions.addNote({ studentId: student.id, body: "x", visibility: "advisor_only" })).ok,
    ).toBe(false);
    expect(
      (
        await actions.confirmAppointment({
          appointmentId: "00000000-0000-0000-0000-000000000000",
          start,
          timeZone: "America/Los_Angeles",
          mode: "video",
        })
      ).ok,
    ).toBe(false);
    await rejectsWith(
      withUserScope(outsider.id, (tx) =>
        tx
          .insert(advisingEvents)
          .values({ createdBy: outsider.id, title: "x", startsAt: new Date() }),
      ),
      /row-level security|violates foreign key|permission denied/i,
    );
    // The portal loader refuses non-advisors.
    expect(await loaders.getActiveAdvisor(outsider.id)).toBeNull();
    expect(await loaders.getActiveAdvisor(advisorA.id)).not.toBeNull();
  });

  it("the directory never exposes invite codes", async () => {
    const dir = await loaders.getAdvisorDirectory(student.id);
    expect(dir.map((d) => d.userId)).toContain(advisorA.id);
    expect(dir.map((d) => d.userId)).not.toContain(advisorB.id);
    for (const d of dir) expect(Object.keys(d)).not.toContain("inviteCode");
  });
});

describe("student privacy and sharing grants", () => {
  it("connecting shares nothing; the advisor sees nothing before accepting", async () => {
    const code = (await profileOf(advisorA))!.inviteCode;
    as(student);
    okRes(await actions.connectByInviteCode({ code: code.toLowerCase(), message: "Hello" }));
    const [rel] = await relationship(student.id, advisorA.id, "pending");
    expect(rel).toBeDefined();
    expect(await visibleTo(advisorA, student.id)).toEqual(NOTHING);
    // A duplicate open request is refused.
    expect((await actions.connectByInviteCode({ code })).ok).toBe(false);
    // The student cannot share before the relationship is active, by action or directly.
    expect((await actions.updateSharing({ advisorId: advisorA.id, scopes: ["lsat"] })).ok).toBe(
      false,
    );
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx
          .insert(advisorSharingGrants)
          .values({ studentId: student.id, advisorId: advisorA.id, scope: "lsat" }),
      ),
      /row-level security/i,
    );
    // The requester cannot accept their own request.
    expect(
      (await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" })).ok,
    ).toBe(false);
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx
          .update(advisingRelationships)
          .set({ status: "active" })
          .where(eq(advisingRelationships.id, rel!.id)),
      ),
      /only the other party/i,
    );
    // Another advisor cannot answer it.
    as(advisorB);
    expect(
      (await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" })).ok,
    ).toBe(false);
    as(advisorA);
    okRes(await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" }));
    expect(await relationship(student.id, advisorA.id, "active")).toHaveLength(1);
  });

  it("an accepted advisor still sees nothing until the student grants a scope", async () => {
    expect(await visibleTo(advisorA, student.id)).toEqual(NOTHING);
    const view = await loaders.getAdvisorStudent(advisorA.id, student.id);
    expect(view).not.toBeNull();
    expect(view!.profile).toBeNull();
    expect(view!.lsat).toBeNull();
    expect(view!.saved).toBeNull();
    expect(view!.apps).toBeNull();
    expect(view!.deadlines).toBeNull();
    expect(view!.progress).toBeNull();
    expect(view!.essays).toEqual([]);
    expect(view!.documents).toEqual([]);
  });

  it("the advisor sees exactly the granted scope and items", async () => {
    as(student);
    okRes(
      await actions.updateSharing({
        advisorId: advisorA.id,
        scopes: ["lsat"],
        essays: [essay1],
        documents: [doc1],
      }),
    );
    const v = await visibleTo(advisorA, student.id);
    expect(v.scores).toBe(2);
    expect(v.profile).toBe(0);
    expect(v.saved).toBe(0);
    expect(v.apps).toBe(0);
    expect(v.checklist).toBe(0);
    expect(v.deadlines).toBe(0);
    expect(v.essays).toEqual([essay1]);
    expect(new Set(v.versions)).toEqual(new Set([essay1]));
    expect(v.docs).toEqual([doc1]);
    expect(v.blobs).toEqual([doc1]);

    const view = (await loaders.getAdvisorStudent(advisorA.id, student.id))!;
    expect(view.profile).toBeNull();
    expect(
      view.lsat!.scores.filter((s) => s.attemptKind === "official").map((s) => s.lsatScore),
    ).toEqual([163]);
    expect(view.lsat!.scores.filter((s) => s.attemptKind === "practice")).toHaveLength(1);
    expect(view.essays.map((e) => e.id)).toEqual([essay1]);
    expect(view.essays[0]!.latest?.versionNumber).toBe(2);
    expect(view.essays[0]!.latest?.content).toBe("Second, better draft.");
    expect(view.documents.map((d) => d.id)).toEqual([doc1]);
    // Progress counts need 'progress' or 'applications'.
    const prog = await withUserScope(advisorA.id, (tx) =>
      tx.execute(sql`select * from app_student_progress(${student.id})`),
    );
    expect(prog.rows).toHaveLength(0);
  });

  it("progress counts appear only when granted, as counts", async () => {
    as(student);
    okRes(
      await actions.updateSharing({
        advisorId: advisorA.id,
        scopes: ["lsat", "progress"],
        essays: [essay1],
        documents: [doc1],
      }),
    );
    const view = (await loaders.getAdvisorStudent(advisorA.id, student.id))!;
    expect(view.progress).toMatchObject({
      applications: 1,
      submitted: 1,
      checklist_done: 1,
      essays_total: 2,
    });
    // 'progress' does not expose the application rows themselves.
    expect(view.apps).toBeNull();
    expect((await visibleTo(advisorA, student.id)).apps).toBe(0);
  });

  it("another advisor and another student see nothing", async () => {
    expect(await visibleTo(advisorB, student.id)).toEqual(NOTHING);
    expect(await loaders.getAdvisorStudent(advisorB.id, student.id)).toBeNull();
    expect(await visibleTo(student2, student.id)).toEqual(NOTHING);
    const grantsSeenByB = await withUserScope(advisorB.id, (tx) =>
      tx.select().from(advisorSharingGrants),
    );
    expect(grantsSeenByB).toHaveLength(0);
    const eventsSeenByS2 = await withUserScope(student2.id, (tx) =>
      tx.select().from(advisorSharingEvents),
    );
    expect(eventsSeenByS2).toHaveLength(0);
  });

  it("the advisor never writes student data or grants", async () => {
    await withUserScope(advisorA.id, async (tx) => {
      const upd = await tx
        .update(applicantTestScores)
        .set({ lsatScore: 180 })
        .where(eq(applicantTestScores.userId, student.id))
        .returning();
      expect(upd).toHaveLength(0);
      const del = await tx.delete(userEssays).where(eq(userEssays.id, essay1)).returning();
      expect(del).toHaveLength(0);
      const delDoc = await tx.delete(userDocuments).where(eq(userDocuments.id, doc1)).returning();
      expect(delDoc).toHaveLength(0);
      // The advisor cannot revoke (or otherwise change) the student's grants either.
      const rev = await tx
        .update(advisorSharingGrants)
        .set({ revokedAt: new Date(), revokedBy: advisorA.id })
        .where(eq(advisorSharingGrants.studentId, student.id))
        .returning();
      expect(rev).toHaveLength(0);
    });
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx.insert(applicantTestScores).values({ userId: student.id, test: "lsat", lsatScore: 180 }),
      ),
      /row-level security/i,
    );
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx.insert(essayVersions).values({
          userId: student.id,
          essayId: essay1,
          versionNumber: 3,
          content: "edited by advisor",
          wordCount: 3,
          characterCount: 17,
        }),
      ),
      /row-level security/i,
    );
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx
          .insert(advisorSharingGrants)
          .values({ studentId: student.id, advisorId: advisorA.id, scope: "profile" }),
      ),
      /row-level security/i,
    );
    const scores = await getDb()
      .select()
      .from(applicantTestScores)
      .where(eq(applicantTestScores.userId, student.id));
    expect(scores.map((s) => s.lsatScore).sort()).toEqual([163, 175]);
    const versions = await getDb()
      .select()
      .from(essayVersions)
      .where(eq(essayVersions.essayId, essay1));
    expect(versions).toHaveLength(2);
  });

  it("a student cannot share someone else's essay or document", async () => {
    const other = await seedStudentData(student2, null, { docs: true });
    as(student);
    expect(
      (await actions.updateSharing({ advisorId: advisorA.id, scopes: [], essays: [other.essay1] }))
        .ok,
    ).toBe(false);
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx.insert(advisorSharingGrants).values({
          studentId: student.id,
          advisorId: advisorA.id,
          scope: "document",
          itemId: other.docs[0]!,
        }),
      ),
      /row-level security/i,
    );
  });
});

describe("unauthorized document access", () => {
  it("a granted advisor downloads the one shared document through a signed URL", async () => {
    const res = await downloadAs(advisorA, doc1);
    expect(res.status).toBe(303);
    const loc = new URL(res.headers.get("location")!);
    const ok = await downloadAs(advisorA, doc1, loc.search);
    expect(ok.status).toBe(200);
    expect(Buffer.from(await ok.arrayBuffer()).toString()).toBe("%PDF-Resume");
    expect(ok.headers.get("content-disposition")).toMatch(/^attachment;/);
    // A signed URL issued to the advisor is useless to anyone else.
    expect((await downloadAs(advisorB, doc1, loc.search)).status).toBe(403);
  });

  it("an ungranted document, another advisor and a stranger are refused", async () => {
    expect((await downloadAs(advisorA, doc2)).status).toBe(404);
    expect((await downloadAs(advisorB, doc1)).status).toBe(404);
    expect((await downloadAs(outsider, doc1)).status).toBe(404);
    as(null);
    const anon = await download(
      new NextRequest(`http://localhost/api/documents/${doc1}/download`),
      {
        params: Promise.resolve({ id: doc1 }),
      },
    );
    expect(anon.status).toBe(401);
    // The owner still downloads normally.
    expect((await downloadAs(student, doc2)).status).toBe(303);
  });

  it("revoking a document grant makes an already-issued link fail", async () => {
    const first = await downloadAs(advisorA, doc1);
    const search = new URL(first.headers.get("location")!).search;
    as(student);
    okRes(
      await actions.updateSharing({
        advisorId: advisorA.id,
        scopes: ["lsat", "progress"],
        essays: [essay1],
        documents: [],
      }),
    );
    expect((await downloadAs(advisorA, doc1, search)).status).toBe(404);
    expect((await downloadAs(advisorA, doc1)).status).toBe(404);
    expect((await visibleTo(advisorA, student.id)).blobs).toEqual([]);
  });

  it("an essay grant exposes only that essay", async () => {
    const v = await visibleTo(advisorA, student.id);
    expect(v.essays).toEqual([essay1]);
    expect(v.versions.every((id) => id === essay1)).toBe(true);
    const e2 = await withUserScope(advisorA.id, (tx) =>
      tx.select().from(essayVersions).where(eq(essayVersions.essayId, essay2)),
    );
    expect(e2).toHaveLength(0);
  });
});

describe("revocation and the sharing log", () => {
  it("revoking a scope hides its rows immediately", async () => {
    as(student);
    okRes(
      await actions.updateSharing({
        advisorId: advisorA.id,
        scopes: ["progress"],
        essays: [essay1],
      }),
    );
    expect((await visibleTo(advisorA, student.id)).scores).toBe(0);
    const grant = (
      await getDb()
        .select()
        .from(advisorSharingGrants)
        .where(
          and(
            eq(advisorSharingGrants.studentId, student.id),
            eq(advisorSharingGrants.scope, "essay"),
          ),
        )
    ).find((g) => !g.revokedAt)!;
    okRes(await actions.revokeGrant({ grantId: grant.id }));
    expect((await visibleTo(advisorA, student.id)).essays).toEqual([]);
    expect((await actions.revokeGrant({ grantId: grant.id })).ok).toBe(false);
  });

  it("every grant and revocation is logged with the student as actor", async () => {
    const events = await loaders.getSharingHistory(student.id, advisorA.id);
    const lsat = events.filter((e) => e.scope === "lsat").map((e) => e.event);
    expect(lsat).toContain("granted");
    expect(lsat).toContain("revoked");
    const doc = events.filter((e) => e.scope === "document");
    expect(doc.map((e) => e.event).sort()).toEqual(["granted", "revoked"]);
    expect(doc.every((e) => e.actorId === student.id && e.itemTitle === "Resume")).toBe(true);
    // The advisor sees the same log for their own grants.
    const seenByAdvisor = await withUserScope(advisorA.id, (tx) =>
      tx.select().from(advisorSharingEvents).where(eq(advisorSharingEvents.studentId, student.id)),
    );
    expect(seenByAdvisor).toHaveLength(events.length);
  });

  it("the sharing log is append-only for everyone", async () => {
    const [ev] = await getDb().select().from(advisorSharingEvents).limit(1);
    await rejectsWith(
      getDb()
        .update(advisorSharingEvents)
        .set({ event: "granted" })
        .where(eq(advisorSharingEvents.id, ev!.id)),
      /append-only/i,
    );
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx
          .update(advisorSharingEvents)
          .set({ event: "granted" })
          .where(eq(advisorSharingEvents.id, ev!.id)),
      ),
      /permission denied/i,
    );
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx.delete(advisorSharingEvents).where(eq(advisorSharingEvents.id, ev!.id)),
      ),
      /permission denied/i,
    );
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx.insert(advisorSharingEvents).values({
          grantId: ev!.grantId,
          studentId: student.id,
          advisorId: advisorA.id,
          scope: "lsat",
          event: "granted",
        }),
      ),
      /permission denied/i,
    );
    // A revoked grant cannot be un-revoked.
    const revoked = (
      await getDb()
        .select()
        .from(advisorSharingGrants)
        .where(eq(advisorSharingGrants.studentId, student.id))
    ).find((g) => g.revokedAt)!;
    await rejectsWith(
      getDb()
        .update(advisorSharingGrants)
        .set({ revokedAt: null })
        .where(eq(advisorSharingGrants.id, revoked.id)),
      /cannot be changed/i,
    );
  });
});

describe("appointments, events and notes", () => {
  let apptId: string;
  it("a student requests only with a connected advisor; only that advisor confirms", async () => {
    as(student);
    expect(
      (await actions.requestAppointment({ advisorId: advisorB.id, topic: "x", mode: "video" })).ok,
    ).toBe(false);
    okRes(
      await actions.requestAppointment({
        advisorId: advisorA.id,
        topic: "Essay review",
        mode: "video",
        preferredTimes: "Mornings",
      }),
    );
    apptId = (
      await getDb()
        .select()
        .from(advisingAppointments)
        .where(eq(advisingAppointments.studentId, student.id))
    )[0]!.id;
    const confirm = {
      appointmentId: apptId,
      start: "2030-02-01T10:00",
      end: "2030-02-01T10:30",
      timeZone: "America/Los_Angeles" as const,
      mode: "video" as const,
      location: "Zoom",
    };
    expect((await actions.confirmAppointment(confirm)).ok).toBe(false); // the student
    as(advisorB);
    expect((await actions.confirmAppointment(confirm)).ok).toBe(false);
    as(advisorA);
    expect((await actions.completeAppointment({ appointmentId: apptId })).ok).toBe(false); // not confirmed
    okRes(await actions.confirmAppointment(confirm));
    const row = (
      await getDb().select().from(advisingAppointments).where(eq(advisingAppointments.id, apptId))
    )[0]!;
    expect(row.status).toBe("confirmed");
    expect(row.scheduledStart!.toISOString()).toBe("2030-02-01T18:00:00.000Z");
    expect((await actions.completeAppointment({ appointmentId: apptId })).ok).toBe(false); // not started
    expect((await actions.declineAppointment({ appointmentId: apptId })).ok).toBe(false);
    as(student);
    okRes(await actions.cancelAppointment({ appointmentId: apptId }));
    expect((await actions.cancelAppointment({ appointmentId: apptId })).ok).toBe(false);
  });

  it("events: draft → publish, audience, capacity and registration", async () => {
    as(advisorA);
    const created = await actions.saveEvent({
      title: "Personal statement workshop",
      kind: "workshop",
      startsAt: "2030-03-01T18:00",
      timeZone: "America/Los_Angeles",
      capacity: "1",
      audience: "my_students",
    });
    okRes(created);
    const id = (created as { data: { id: string } }).data.id;
    // A draft is invisible to students and cannot be registered for.
    expect((await loaders.getStudentEvents(student.id)).map((e) => e.id)).not.toContain(id);
    as(student);
    expect((await actions.registerForEvent({ eventId: id })).ok).toBe(false);
    as(advisorA);
    okRes(await actions.setEventStatus({ id, status: "published" }));
    expect((await actions.setEventStatus({ id, status: "published" })).ok).toBe(false);
    // 'my_students' hides it from a student who is not connected.
    expect((await loaders.getStudentEvents(student2.id)).map((e) => e.id)).not.toContain(id);
    as(student);
    okRes(await actions.registerForEvent({ eventId: id }));
    expect(
      (await loaders.getStudentEvents(student.id)).find((e) => e.id === id)?.registration,
    ).toBe("registered");
    // Capacity 1 is enforced in the database, even for a direct insert.
    as(advisorA);
    okRes(
      await actions.saveEvent({
        id,
        title: "Personal statement workshop",
        kind: "workshop",
        startsAt: "2030-03-01T18:00",
        timeZone: "America/Los_Angeles",
        capacity: "1",
        audience: "public",
      }),
    );
    as(student2);
    const full = await actions.registerForEvent({ eventId: id });
    expect(full.ok).toBe(false);
    await rejectsWith(
      withUserScope(student2.id, async (tx) => {
        const { advisingEventRegistrations } = await import("@/db/schema");
        await tx.insert(advisingEventRegistrations).values({ eventId: id, userId: student2.id });
      }),
      /full/i,
    );
    as(advisorA);
    const view = (await loaders.getAdvisorEvent(advisorA.id, id))!;
    expect(view.registrations.filter((r) => r.status === "registered")).toHaveLength(1);
    expect(view.names.get(student.id)?.name).toBe(student.name);
    okRes(await actions.setEventStatus({ id, status: "cancelled" }));
    expect((await actions.deleteEvent({ id })).ok).toBe(false);
  });

  it("events: only the host records attendance, for connected students, once started", async () => {
    const { advisingEventRegistrations: regs } = await import("@/db/schema");
    as(advisorA);
    const created = await actions.saveEvent({
      title: "Admissions Q&A",
      kind: "workshop",
      startsAt: "2030-04-01T18:00",
      timeZone: "America/Los_Angeles",
      capacity: "",
      audience: "public",
    });
    okRes(created);
    const id = (created as { data: { id: string } }).data.id;
    okRes(await actions.setEventStatus({ id, status: "published" }));
    as(student);
    okRes(await actions.registerForEvent({ eventId: id }));
    as(student2);
    okRes(await actions.registerForEvent({ eventId: id }));
    const regOf = async (uid: string) =>
      (
        await getDb()
          .select()
          .from(regs)
          .where(and(eq(regs.eventId, id), eq(regs.userId, uid)))
      )[0]!;
    const r1 = await regOf(student.id);
    const r2 = await regOf(student2.id);

    // A student can never record their own attendance, by update or by insert.
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx.update(regs).set({ status: "attended" }).where(eq(regs.id, r1.id)),
      ),
      /only the host/i,
    );
    as(student2);
    okRes(await actions.cancelRegistration({ eventId: id }));
    await rejectsWith(
      withUserScope(student2.id, (tx) =>
        tx.update(regs).set({ status: "attended" }).where(eq(regs.id, r2.id)),
      ),
      /only the host/i,
    );
    okRes(await actions.registerForEvent({ eventId: id }));

    // Not before the event starts.
    as(advisorA);
    expect(await actions.setAttendance({ registrationId: r1.id, attended: true })).toMatchObject({
      ok: false,
      code: "invalid",
    });
    await getDb()
      .update(advisingEvents)
      .set({ startsAt: new Date(Date.now() - 3_600_000) })
      .where(eq(advisingEvents.id, id));

    okRes(await actions.setAttendance({ registrationId: r1.id, attended: true }));
    expect((await regOf(student.id)).status).toBe("attended");
    okRes(await actions.setAttendance({ registrationId: r1.id, attended: false }));
    expect((await regOf(student.id)).status).toBe("registered");
    okRes(await actions.setAttendance({ registrationId: r1.id, attended: true }));

    // Not for a registrant who is not connected to the host, and never for another advisor.
    expect((await actions.setAttendance({ registrationId: r2.id, attended: true })).ok).toBe(false);
    expect((await regOf(student2.id)).status).toBe("registered");
    as(advisorB);
    expect(await actions.setAttendance({ registrationId: r1.id, attended: false })).toMatchObject({
      ok: false,
    });
    expect((await regOf(student.id)).status).toBe("attended");

    // The host cannot cancel a registration or move it to someone else.
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx.update(regs).set({ status: "cancelled" }).where(eq(regs.id, r1.id)),
      ),
      /only mark or unmark/i,
    );
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx.update(regs).set({ userId: student2.id }).where(eq(regs.id, r1.id)),
      ),
      /cannot move|duplicate|unique/i,
    );
    // The student cannot cancel or rewrite a recorded attendance.
    await rejectsWith(
      withUserScope(student.id, (tx) =>
        tx.update(regs).set({ status: "cancelled" }).where(eq(regs.id, r1.id)),
      ),
      /only the host/i,
    );
    as(advisorA);
    okRes(await actions.setEventStatus({ id, status: "cancelled" }));
  });

  it("notes: advisor-only notes stay private; shared notes reach the student", async () => {
    as(advisorA);
    okRes(
      await actions.addNote({
        studentId: student.id,
        body: "Private observation",
        visibility: "advisor_only",
      }),
    );
    okRes(
      await actions.addNote({
        studentId: student.id,
        body: "Shared next steps",
        visibility: "shared_with_student",
      }),
    );
    as(advisorB);
    expect(
      (await actions.addNote({ studentId: student.id, body: "x", visibility: "advisor_only" })).ok,
    ).toBe(false);
    const { notes } = await loaders.getStudentResources(student.id);
    expect(notes.map((n) => n.n.body)).toEqual(["Shared next steps"]);
    const seenByB = await loaders.getAdvisorStudent(advisorB.id, student.id);
    expect(seenByB).toBeNull();
  });
});

describe("ending a relationship", () => {
  it("revokes every grant, logs it, hides everything and cannot be reactivated", async () => {
    as(student);
    okRes(
      await actions.updateSharing({
        advisorId: advisorA.id,
        scopes: ["profile", "applications"],
        essays: [essay1],
      }),
    );
    expect((await visibleTo(advisorA, student.id)).apps).toBe(1);
    const [rel] = await relationship(student.id, advisorA.id, "active");
    const grantsFor = () =>
      getDb()
        .select()
        .from(advisorSharingGrants)
        .where(
          and(
            eq(advisorSharingGrants.studentId, student.id),
            eq(advisorSharingGrants.advisorId, advisorA.id),
          ),
        );
    const activeBefore = (await grantsFor()).filter((g) => !g.revokedAt).map((g) => g.id);
    expect(activeBefore).toHaveLength(3);
    as(advisorA);
    okRes(await actions.respondToRelationship({ relationshipId: rel!.id, action: "end" }));
    const after = await grantsFor();
    expect(after.every((g) => g.revokedAt !== null)).toBe(true);
    expect(
      after.filter((g) => activeBefore.includes(g.id)).every((g) => g.revokedBy === advisorA.id),
    ).toBe(true);
    const revokedEvents = await getDb()
      .select()
      .from(advisorSharingEvents)
      .where(
        and(
          eq(advisorSharingEvents.studentId, student.id),
          eq(advisorSharingEvents.event, "revoked"),
        ),
      );
    expect(revokedEvents.filter((e) => e.actorId === advisorA.id).length).toBeGreaterThanOrEqual(3);
    expect(await visibleTo(advisorA, student.id)).toEqual(NOTHING);
    expect(await loaders.getAdvisorStudent(advisorA.id, student.id)).toBeNull();
    // Notes can no longer be written for this student.
    expect(
      (await actions.addNote({ studentId: student.id, body: "x", visibility: "advisor_only" })).ok,
    ).toBe(false);
    // Neither party can reopen it.
    expect(
      (await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" })).ok,
    ).toBe(false);
    as(student);
    expect(
      (await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" })).ok,
    ).toBe(false);
    // Nor directly in the database: the transition trigger refuses it.
    await rejectsWith(
      withUserScope(advisorA.id, (tx) =>
        tx
          .update(advisingRelationships)
          .set({ status: "active" })
          .where(eq(advisingRelationships.id, rel!.id)),
      ),
      /cannot be reopened/i,
    );
    // A new request is a new, pending relationship with nothing shared.
    okRes(await actions.requestAdvisor({ advisorId: advisorA.id, message: null }));
    const pending = await relationship(student.id, advisorA.id, "pending");
    expect(pending).toHaveLength(1);
    expect(pending[0]!.id).not.toBe(rel!.id);
    as(advisorA);
    okRes(
      await actions.respondToRelationship({ relationshipId: pending[0]!.id, action: "accept" }),
    );
    expect(await visibleTo(advisorA, student.id)).toEqual(NOTHING);
  });

  it("deactivating an advisor hides shared data and blocks portal actions", async () => {
    as(student);
    okRes(await actions.updateSharing({ advisorId: advisorA.id, scopes: ["lsat"] }));
    expect((await visibleTo(advisorA, student.id)).scores).toBe(2);
    as(admin);
    okRes(await actions.setAdvisorStatus({ userId: advisorA.id, status: "inactive" }));
    expect(await visibleTo(advisorA, student.id)).toEqual(NOTHING);
    expect(await loaders.getActiveAdvisor(advisorA.id)).toBeNull();
    as(advisorA);
    expect(
      (
        await actions.saveResource({
          title: "x",
          kind: "link",
          audience: "public",
          published: true,
        })
      ).ok,
    ).toBe(false);
    as(admin);
    okRes(await actions.setAdvisorStatus({ userId: advisorA.id, status: "active" }));
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.entityId, advisorA.id));
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        "advisor_role_granted",
        "advisor_deactivated",
        "advisor_reactivated",
      ]),
    );
    as(student);
    okRes(await actions.updateSharing({ advisorId: advisorA.id, scopes: [] }));
  });
});

describe("aggregate reporting suppression", () => {
  it("hides any group with fewer than 5 students, for the advisor and the institution", async () => {
    // Six more students connect to advisor A and share their LSAT history: five score in the
    // 160–164 band and one in 150–154. The original student shares nothing.
    const scores = [160, 161, 162, 163, 164, 151];
    for (const [i, score] of scores.entries()) {
      const s = await createUser(`adv-cohort-${i}`);
      await withUserScope(s.id, (tx) =>
        tx
          .insert(applicantTestScores)
          .values({ userId: s.id, test: "lsat", lsatScore: score, attemptKind: "official" }),
      );
      as(s);
      okRes(await actions.requestAdvisor({ advisorId: advisorA.id, message: null }));
      const [rel] = await relationship(s.id, advisorA.id, "pending");
      as(advisorA);
      okRes(await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" }));
      as(s);
      okRes(await actions.updateSharing({ advisorId: advisorA.id, scopes: ["lsat"] }));
    }
    const report = await loaders.getAdvisorReport(advisorA.id);
    const cell = (metric: string, bucket: string) =>
      report.find((r) => r.metric === metric)!.cells.find((c) => c.bucket === bucket)!;
    expect(cell("students", "active")).toMatchObject({ count: 7, hidden: false });
    expect(cell("sharing", "lsat")).toMatchObject({ count: 6, hidden: false });
    expect(cell("lsat_band", "160-164")).toMatchObject({ count: 5, hidden: false });
    expect(cell("lsat_band", "150-154")).toMatchObject({ count: null, hidden: true });
    expect(cell("sharing", "profile")).toMatchObject({ count: null, hidden: true });
    // The appointment group (one student) is hidden.
    expect(report.find((r) => r.metric === "appointments")!.cells.every((c) => c.hidden)).toBe(
      true,
    );

    // The faculty administrator of the same institution gets the same suppressed aggregates.
    const fac = (await loaders.getActiveAdvisor(facAdmin.id))!;
    const inst = (await loaders.getInstitutionReport(fac))!;
    const icell = (metric: string, bucket: string) =>
      inst.find((r) => r.metric === metric)!.cells.find((c) => c.bucket === bucket)!;
    expect(icell("lsat_band", "160-164")).toMatchObject({ count: 5, hidden: false });
    expect(icell("lsat_band", "150-154").hidden).toBe(true);
    expect(icell("students", "active").count).toBe(7);
    // The SQL function itself returns NULL below 5, so nothing small leaves the database.
    const raw = await withUserScope(facAdmin.id, (tx) =>
      tx.execute(sql`select * from app_institution_report()`),
    );
    const rows = raw.rows as Array<{ metric: string; bucket: string; students: number | null }>;
    expect(
      rows.find((r) => r.metric === "lsat_band" && r.bucket === "150-154")?.students,
    ).toBeNull();
    expect(rows.every((r) => r.students === null || r.students >= 5)).toBe(true);
    // Other roles and other institutions get nothing.
    for (const u of [advisorA, advisorB, student, outsider]) {
      const r = await withUserScope(u.id, (tx) =>
        tx.execute(sql`select * from app_institution_report()`),
      );
      expect(r.rows).toHaveLength(0);
    }
    expect(
      await loaders.getInstitutionReport((await loaders.getActiveAdvisor(advisorB.id))!),
    ).toBeNull();
  });
});

describe("advisor-initiated invitations (no account enumeration, one-time link)", () => {
  let advC: U, advD: U, invitee: U, invitee2: U, invitee3: U, student4: U, bystander: U;
  let inviteeToken = "";
  const ghost = () => `nobody-${Math.random().toString(36).slice(2)}@example.test`;
  const INVALID = { ok: false, error: INVALID_LINK_MESSAGE, code: "not_found" };
  /** The advisor-facing view with the per-row identity removed. */
  const shape = (i: { status: string; student: unknown; message: string | null }) => ({
    status: i.status,
    student: i.student,
    message: i.message,
  });
  async function invite(adv: U, email: string, message?: string) {
    as(adv);
    const res = await actions.createInvitation({ email, message });
    okRes(res);
    return (res as { data: { token: string } }).data.token;
  }
  async function invitationsOf(adv: U) {
    return loaders.getAdvisorInvitations(adv.id);
  }
  async function rawInvitation(advisorId: string, email: string) {
    return (
      await getDb()
        .select()
        .from(advisingInvitations)
        .where(
          and(eq(advisingInvitations.advisorId, advisorId), eq(advisingInvitations.email, email)),
        )
    ).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  }
  async function backdate(id: string) {
    await getDb().execute(
      sql`update advising_invitations set created_at = now() - interval '31 days',
            expires_at = now() - interval '1 day' where id = ${id}::uuid`,
    );
  }
  const accept = (u: U, token: string) => {
    as(u);
    return actions.acceptInvitation({ token });
  };
  const decline = (u: U, token: string) => {
    as(u);
    return actions.declineInvitation({ token });
  };

  beforeAll(async () => {
    advC = await createUser("inv-advisor-c");
    advD = await createUser("inv-advisor-d");
    invitee = await createUser("inv-student");
    invitee2 = await createUser("inv-student2");
    invitee3 = await createUser("inv-student3");
    student4 = await createUser("inv-student4");
    bystander = await createUser("inv-bystander");
    as(admin);
    for (const [u, name] of [
      [advC, "Advisor C"],
      [advD, "Advisor D"],
    ] as const)
      okRes(
        await actions.grantAdvisorRole({
          email: u.email,
          role: "faculty_advisor",
          displayName: name,
          institution: "Invite University",
        }),
      );
    await seedStudentData(invitee, 160);
    as(null);
  });

  it("gives the advisor an identical result for an email with and without an account", async () => {
    as(advC);
    const nobody = ghost();
    const withAccount = await actions.createInvitation({
      email: invitee.email,
      message: "Join my advising group",
    });
    const without = await actions.createInvitation({
      email: nobody,
      message: "Join my advising group",
    });
    okRes(withAccount);
    okRes(without);
    const t1 = (withAccount as { data: { token: string } }).data.token;
    const t2 = (without as { data: { token: string } }).data.token;
    expect(t1).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t2).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t1).not.toBe(t2);
    inviteeToken = t1;
    // Apart from the random token the two responses are the same object.
    const noToken = (r: unknown) => ({
      ...(r as object),
      data: Object.keys((r as { data: object }).data),
    });
    expect(noToken(withAccount)).toEqual(noToken(without));

    const list = await invitationsOf(advC);
    const a = list.find((i) => i.email === invitee.email)!;
    const b = list.find((i) => i.email === nobody)!;
    expect(shape(a)).toEqual(shape(b));
    expect(a.status).toBe("waiting");
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    const raw = await withUserScope(advC.id, (tx) =>
      tx.execute(sql`select * from app_advisor_invitations()`),
    );
    const rows = raw.rows as Array<Record<string, unknown>>;
    const strip = (r: Record<string, unknown> | undefined) => ({
      ...r,
      id: null,
      email: null,
      created_at: null,
      expires_at: null,
    });
    expect(strip(rows.find((r) => r.email === invitee.email))).toEqual(
      strip(rows.find((r) => r.email === nobody)),
    );
    expect(JSON.stringify(rows)).not.toContain(t1);

    // Re-inviting either address gives the same answer, and no new link.
    const again1 = await actions.createInvitation({ email: invitee.email.toUpperCase() });
    const again2 = await actions.createInvitation({ email: nobody });
    expect(again1).toEqual(again2);
    expect(again1.ok).toBe(false);
  });

  it("stores only the SHA-256 of the token", async () => {
    const token = await invite(advD, invitee2.email.toUpperCase());
    const row = (await rawInvitation(advD.id, invitee2.email.toLowerCase()))!;
    expect(row.tokenHash).toBe(hashInvitationToken(token));
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(token);
    // The database hashes a presented token the same way.
    const h = await getDb().execute(sql`select app_invitation_token_hash(${token}::text) as h`);
    expect((h.rows[0] as { h: string }).h).toBe(row.tokenHash);
    // A malformed hash is refused by the constraint and by the create function.
    await rejectsWith(
      getDb().execute(
        sql`insert into advising_invitations (advisor_id, email, token_hash) values (${advD.id}, 'h@example.test', 'abc')`,
      ),
      /advising_invitations_token_hash/,
    );
    await rejectsWith(
      withUserScope(advD.id, (tx) =>
        tx.execute(sql`select app_create_advising_invitation('h@example.test', null, null)`),
      ),
      /needs a link token/,
    );
  });

  it("nothing is listed or readable by email match, and the advisor sees no name", async () => {
    // Students (including the invited one) have no access to the table at all now.
    for (const u of [invitee, invitee2, bystander, advC]) {
      await rejectsWith(
        withUserScope(u.id, (tx) => tx.select().from(advisingInvitations)),
        /permission denied/,
      );
    }
    // Without the token the invited student cannot see the invitation.
    for (const t of ["", "x", "A".repeat(43)])
      expect(await loaders.getInvitationByToken(invitee.id, t)).toBeNull();
    const none = await withUserScope(invitee.id, (tx) =>
      tx.execute(sql`select * from app_invitation_by_token(${"A".repeat(43)}::text)`),
    );
    expect(none.rows).toHaveLength(0);

    const list = await invitationsOf(advC);
    // Fixture emails embed the user id, so check everything except the address the advisor typed.
    const json = JSON.stringify(list.map(({ email: _typed, ...rest }) => rest));
    expect(json).not.toContain(invitee.id);
    expect(json).not.toContain(invitee.name);
    expect(list.every((i) => i.student === null)).toBe(true);
    await rejectsWith(
      withUserScope(advC.id, (tx) =>
        tx.insert(advisingInvitations).values({
          advisorId: advC.id,
          email: "direct@example.test",
          expiresAt: new Date(Date.now() + 30 * 86400_000),
        }),
      ),
      /permission denied/,
    );
    await rejectsWith(
      withUserScope(bystander.id, (tx) =>
        tx.execute(
          sql`select app_create_advising_invitation('x@example.test', null, ${"a".repeat(64)})`,
        ),
      ),
      /only an active advisor/,
    );
    as(bystander);
    expect((await actions.createInvitation({ email: invitee.email })).ok).toBe(false);
  });

  it("a link shows the invitation only to the account with the invited email", async () => {
    const token = await invite(advC, invitee3.email, "Hello from C");
    const mine = await loaders.getInvitationByToken(invitee3.id, token);
    expect(mine).toMatchObject({
      message: "Hello from C",
      advisor: { displayName: "Advisor C", institution: "Invite University" },
    });
    expect(mine!.advisor).not.toHaveProperty("inviteCode");
    for (const u of [bystander, invitee, advC, advD])
      expect(await loaders.getInvitationByToken(u.id, token)).toBeNull();
    // Withdraw so later tests start clean.
    as(advC);
    okRes(
      await actions.withdrawInvitation({
        invitationId: (await rawInvitation(advC.id, invitee3.email))!.id,
      }),
    );
  });

  it("every failure gives the same generic answer", async () => {
    const token = await invite(advD, invitee3.email);
    const results = [
      await accept(invitee3, "A".repeat(43)), // unknown token
      await accept(invitee3, "not a token"), // malformed
      await accept(bystander, token), // right token, wrong account
      await decline(bystander, token),
      await accept(advD, token), // the advisor's own link
    ];
    for (const r of results) expect(r).toEqual(INVALID);
    // Still pending and usable by the right account afterwards.
    expect((await rawInvitation(advD.id, invitee3.email))!.status).toBe("pending");
    expect(await loaders.getInvitationByToken(invitee3.id, token)).not.toBeNull();
    // Withdrawn: the same answer.
    as(advD);
    okRes(
      await actions.withdrawInvitation({
        invitationId: (await rawInvitation(advD.id, invitee3.email))!.id,
      }),
    );
    expect(await accept(invitee3, token)).toEqual(INVALID);
    expect(await decline(invitee3, token)).toEqual(INVALID);
    expect(await loaders.getInvitationByToken(invitee3.id, token)).toBeNull();
    // Expired: the same answer.
    const t2 = await invite(advD, invitee3.email);
    await backdate((await rawInvitation(advD.id, invitee3.email))!.id);
    expect(await loaders.getInvitationByToken(invitee3.id, t2)).toBeNull();
    expect(await accept(invitee3, t2)).toEqual(INVALID);
    expect(await decline(invitee3, t2)).toEqual(INVALID);
    as(advD);
    expect(
      (
        await actions.withdrawInvitation({
          invitationId: (await rawInvitation(advD.id, invitee3.email))!.id,
        })
      ).ok,
    ).toBe(false);
    expect(await relationship(invitee3.id, advC.id)).toHaveLength(0);
    expect(await relationship(invitee3.id, advD.id)).toHaveLength(0);
  });

  it("the database refuses acceptance without the right token", async () => {
    const token = await invite(advD, student4.email);
    const id = (await rawInvitation(advD.id, student4.email))!.id;
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`select app_accept_advising_invitation(null::text)`),
      ),
      /not valid for your account/,
    );
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`select app_accept_advising_invitation(${"B".repeat(43)}::text)`),
      ),
      /not valid for your account/,
    );
    // The 0024 id-only function is gone.
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`select app_accept_advising_invitation(${id}::uuid)`),
      ),
      /does not exist/,
    );
    // The hash itself is not a token.
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`select app_accept_advising_invitation(${hashInvitationToken(token)}::text)`),
      ),
      /not valid for your account/,
    );
    // Right token, wrong account.
    await rejectsWith(
      withUserScope(bystander.id, (tx) =>
        tx.execute(sql`select app_accept_advising_invitation(${token}::text)`),
      ),
      /not valid for your account/,
    );
    // No direct writes, and the claim helper is not callable.
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`update advising_invitations set status = 'accepted' where id = ${id}::uuid`),
      ),
      /permission denied/,
    );
    await rejectsWith(
      withUserScope(student4.id, (tx) =>
        tx.execute(sql`select app_claim_invitation_token(${token}::text)`),
      ),
      /permission denied/,
    );
    expect(await relationship(student4.id, advD.id)).toHaveLength(0);
    // The owner connection (administration) is unrestricted.
    await getDb().execute(
      sql`update advising_invitations set status = 'withdrawn' where id = ${id}::uuid`,
    );
    expect((await rawInvitation(advD.id, student4.email))!.status).toBe("withdrawn");
  });

  it("accepting with the link creates an active relationship sharing nothing, once", async () => {
    const token = inviteeToken;
    expect(await loaders.getInvitationByToken(invitee.id, token)).toMatchObject({
      message: "Join my advising group",
    });
    okRes(await accept(invitee, token));
    const rels = await relationship(invitee.id, advC.id);
    expect(rels).toHaveLength(1);
    expect(rels[0]).toMatchObject({ status: "active", requestedBy: "advisor" });
    expect(rels[0]!.respondedAt).not.toBeNull();
    const grants = await getDb()
      .select()
      .from(advisorSharingGrants)
      .where(eq(advisorSharingGrants.studentId, invitee.id));
    expect(grants).toHaveLength(0);
    expect(await visibleTo(advC, invitee.id)).toEqual(NOTHING);
    expect(await rawInvitation(advC.id, invitee.email)).toMatchObject({
      status: "accepted",
      relationshipId: rels[0]!.id,
    });
    // The link works once.
    expect(await accept(invitee, token)).toEqual(INVALID);
    expect(await decline(invitee, token)).toEqual(INVALID);
    expect(await loaders.getInvitationByToken(invitee.id, token)).toBeNull();
    expect(await relationship(invitee.id, advC.id)).toHaveLength(1);

    // Now, and only now, the advisor sees who accepted; an accepted one cannot be withdrawn.
    const accepted = (await invitationsOf(advC)).find((i) => i.email === invitee.email)!;
    expect(accepted.status).toBe("accepted");
    expect(accepted.student).toMatchObject({ id: invitee.id, name: invitee.name });
    as(advC);
    expect((await actions.withdrawInvitation({ invitationId: accepted.id })).ok).toBe(false);
  });

  it("a decline by link is indistinguishable from no response, then expires like one", async () => {
    const nobody = ghost();
    const token = await invite(advC, invitee2.email);
    await invite(advC, nobody);
    // Decline is token-only: the wrong account cannot decline it.
    expect(await decline(bystander, token)).toEqual(INVALID);
    okRes(await decline(invitee2, token));
    expect((await rawInvitation(advC.id, invitee2.email))!.status).toBe("declined");
    expect(await accept(invitee2, token)).toEqual(INVALID);

    const list = await invitationsOf(advC);
    const declined = list.find((i) => i.email === invitee2.email)!;
    const silent = list.find((i) => i.email === nobody)!;
    expect(declined.status).toBe("waiting");
    expect(shape(declined)).toEqual(shape(silent));
    expect(declined.expiresAt.getTime() - declined.createdAt.getTime()).toBe(30 * 86400_000);
    as(advC);
    expect(await actions.createInvitation({ email: invitee2.email })).toEqual(
      await actions.createInvitation({ email: nobody }),
    );
    await backdate(declined.id);
    await backdate(silent.id);
    const later = await invitationsOf(advC);
    expect(later.find((i) => i.id === declined.id)!.status).toBe("expired");
    expect(later.find((i) => i.id === silent.id)!.status).toBe("expired");
    // An expired address can be invited again, with a new link.
    expect(await invite(advC, nobody)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("a link activates a pending request the student already sent", async () => {
    as(student4);
    okRes(
      await actions.connectByInviteCode({
        code: (await profileOf(advC))!.inviteCode,
        message: null,
      }),
    );
    expect(await relationship(student4.id, advC.id, "pending")).toHaveLength(1);
    const token = await invite(advC, student4.email);
    okRes(await accept(student4, token));
    const rels = await relationship(student4.id, advC.id);
    expect(rels).toHaveLength(1);
    expect(rels[0]).toMatchObject({ status: "active", requestedBy: "student" });
  });

  it("limits an advisor to 50 open invitations", async () => {
    const values = Array.from({ length: 50 }, (_, i) => ({
      advisorId: advD.id,
      email: `bulk-${i}-${Math.random().toString(36).slice(2)}@example.test`,
      expiresAt: sql`now() + interval '30 days'` as unknown as Date,
    }));
    const open = (await invitationsOf(advD)).filter((i) => i.status === "waiting").length;
    await getDb()
      .insert(advisingInvitations)
      .values(values.slice(0, Math.max(0, 49 - open)));
    as(advD);
    okRes(await actions.createInvitation({ email: ghost() }));
    const over = await actions.createInvitation({ email: ghost() });
    expect(over.ok).toBe(false);
    expect(over.ok ? "" : over.error).toMatch(/50 open invitations/);
    await getDb()
      .delete(advisingInvitations)
      .where(and(eq(advisingInvitations.advisorId, advD.id), sql`email like 'bulk-%'`));
  });
});

describe("appointment time zones", () => {
  it("stores the student's zone on request and the advisor's zone on confirm", async () => {
    const studentU = (
      await getDb()
        .select({ id: advisingRelationships.studentId })
        .from(advisingRelationships)
        .innerJoin(advisorProfiles, eq(advisorProfiles.userId, advisingRelationships.advisorId))
        .where(
          and(
            eq(advisingRelationships.status, "active"),
            eq(advisingRelationships.requestedBy, "advisor"),
            eq(advisorProfiles.displayName, "Advisor C"),
          ),
        )
    )[0]!;
    const advC = (
      await getDb()
        .select({ id: advisorProfiles.userId })
        .from(advisorProfiles)
        .where(eq(advisorProfiles.displayName, "Advisor C"))
    )[0]!;
    const studentUser = { id: studentU.id, email: "", name: "", emailVerified: true };
    const advisorUser = { id: advC.id, email: "", name: "", emailVerified: true };

    as(studentUser);
    const bad = await actions.requestAppointment({
      advisorId: advC.id,
      topic: "Zone test",
      mode: "video",
      timeZone: "Europe/Paris" as never,
    });
    expect(bad.ok).toBe(false);
    okRes(
      await actions.requestAppointment({
        advisorId: advC.id,
        topic: "Zone test",
        mode: "video",
        preferredTimes: "Tuesday after 3 PM",
        timeZone: "America/New_York",
      }),
    );
    const appt = (
      await getDb()
        .select()
        .from(advisingAppointments)
        .where(
          and(
            eq(advisingAppointments.studentId, studentU.id),
            eq(advisingAppointments.topic, "Zone test"),
          ),
        )
    )[0]!;
    expect(appt.timeZone).toBe("America/New_York");

    as(advisorUser);
    okRes(
      await actions.confirmAppointment({
        appointmentId: appt.id,
        start: "2027-03-02T15:00",
        timeZone: "America/Chicago",
        mode: "video",
      }),
    );
    const confirmed = (
      await getDb().select().from(advisingAppointments).where(eq(advisingAppointments.id, appt.id))
    )[0]!;
    expect(confirmed.timeZone).toBe("America/Chicago");
    expect(confirmed.scheduledStart!.toISOString()).toBe("2027-03-02T21:00:00.000Z");
    const { appointments } = await loaders.getStudentAppointments(studentU.id);
    expect(appointments.find((r) => r.a.id === appt.id)!.a.timeZone).toBe("America/Chicago");

    // The database rejects a zone outside the list, even from the owner connection.
    await rejectsWith(
      getDb().execute(
        sql`update advising_appointments set time_zone = 'Europe/Paris' where id = ${appt.id}::uuid`,
      ),
      /advising_appointments_time_zone/,
    );
    // Older rows without a zone stay valid (NULL).
    await getDb().execute(
      sql`update advising_appointments set time_zone = null where id = ${appt.id}::uuid`,
    );
  });
});
