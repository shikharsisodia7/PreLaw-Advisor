import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  advisingRelationships,
  advisorProfiles,
  essayVersionComments,
  essayVersions,
  userEssays,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { createUser } from "./helpers";

/*
 * Advisor comments on an essay version. Every database check runs as prelaw_app_user through
 * withUserScope, so the RLS policies in drizzle/0037 decide: the advisor reads and writes only
 * while the student shares that essay; the student reads and resolves; a second student sees
 * nothing; revoking hides the comments from the advisor and never deletes them.
 */

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { and: andFn, eq: eqFn } = await import("drizzle-orm");
  return {
    getSessionUser: async () => session.current,
    requireUser: async () => session.current,
    assertAdmin: async () => {
      const u = session.current;
      const isAdmin =
        u &&
        (
          await db()
            .select()
            .from(roles)
            .where(andFn(eqFn(roles.userId, u.id), eqFn(roles.role, "admin")))
        ).length > 0;
      if (!isAdmin) throw new Error("Not authorized");
      return u;
    },
  };
});

const advising = await import("@/server/actions/advising");
const { setEssayCommentResolved } = await import("@/server/actions/workspace");
const { getAdvisorStudent } = await import("@/server/advising");

type U = Awaited<ReturnType<typeof createUser>>;
let student: U, advisor: U, other: U, admin: U, otherAdvisor: U;
let essayId: string, v1: string, v2: string, privateEssay: string, privateVersion: string;
let otherStudentVersion: string, otherStudentEssay: string;

const as = (u: U | null) => {
  session.current = u;
};
const ok = (r: { ok: boolean; error?: string }) => {
  expect(r.error ?? "").toBe("");
  expect(r.ok).toBe(true);
};

async function connect(adv: U, stu: U, name: string) {
  as(admin);
  ok(
    await advising.grantAdvisorRole({ email: adv.email, role: "peer_advisor", displayName: name }),
  );
  const [p] = await getDb()
    .select()
    .from(advisorProfiles)
    .where(eq(advisorProfiles.userId, adv.id));
  as(stu);
  ok(await advising.connectByInviteCode({ code: p!.inviteCode }));
  const rels = await getDb()
    .select()
    .from(advisingRelationships)
    .where(eq(advisingRelationships.advisorId, adv.id));
  as(adv);
  for (const r of rels.filter((x) => x.studentId === stu.id && x.status === "pending"))
    ok(await advising.respondToRelationship({ relationshipId: r.id, action: "accept" }));
}

async function shareEssays(essays: string[]) {
  as(student);
  ok(await advising.updateSharing({ advisorId: advisor.id, scopes: [], essays, documents: [] }));
}

async function makeEssay(owner: U, title: string, versions: number) {
  return withUserScope(owner.id, async (tx) => {
    const [e] = await tx
      .insert(userEssays)
      .values({ userId: owner.id, title, kind: "personal_statement" })
      .returning();
    const ids: string[] = [];
    for (let n = 1; n <= versions; n++) {
      const [v] = await tx
        .insert(essayVersions)
        .values({
          userId: owner.id,
          essayId: e!.id,
          versionNumber: n,
          content: `${title} draft ${n}`,
          wordCount: 3,
          characterCount: 20,
        })
        .returning();
      ids.push(v!.id);
    }
    return { essay: e!.id, versions: ids };
  });
}

/** What a user's own RLS scope returns from essay_version_comments for the student. */
const visibleTo = (u: U, owner: U = student) =>
  withUserScope(u.id, (tx) =>
    tx.select().from(essayVersionComments).where(eq(essayVersionComments.userId, owner.id)),
  );

/** A direct insert as `u`, bypassing the action, to prove the policy itself. */
const insertAs = (u: U, values: { essayId: string; versionId: string; owner?: U }) =>
  withUserScope(u.id, (tx) =>
    tx.insert(essayVersionComments).values({
      userId: (values.owner ?? student).id,
      essayId: values.essayId,
      essayVersionId: values.versionId,
      authorId: u.id,
      body: "Direct insert",
    }),
  );

beforeAll(async () => {
  student = await createUser("ec-student");
  advisor = await createUser("ec-advisor");
  otherAdvisor = await createUser("ec-advisor2");
  other = await createUser("ec-other");
  admin = await createUser("ec-admin");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin" });
  await connect(advisor, student, "Essay Advisor");
  await connect(otherAdvisor, student, "Second Advisor");
  const a = await makeEssay(student, "Shared statement", 2);
  essayId = a.essay;
  [v1, v2] = a.versions as [string, string];
  const b = await makeEssay(student, "Private essay", 1);
  privateEssay = b.essay;
  privateVersion = b.versions[0]!;
  const c = await makeEssay(other, "Other student essay", 1);
  otherStudentEssay = c.essay;
  otherStudentVersion = c.versions[0]!;
});
beforeEach(() => as(null));
afterAll(async () => {
  await getPool().end();
});

describe("without the essay scope", () => {
  it("the advisor can neither write nor read a comment", async () => {
    as(advisor);
    const r = await advising.addEssayComment({
      studentId: student.id,
      essayVersionId: v2,
      body: "Should not save",
    });
    expect(r.ok).toBe(false);
    await expect(insertAs(advisor, { essayId, versionId: v2 })).rejects.toThrow();
    expect(await visibleTo(advisor)).toEqual([]);
  });
});

describe("while the student shares the essay", () => {
  it("the advisor comments on a specific version and reads only their own comments", async () => {
    await shareEssays([essayId]);
    as(advisor);
    ok(
      await advising.addEssayComment({
        studentId: student.id,
        essayVersionId: v1,
        body: "Tighten the opening paragraph.",
      }),
    );
    ok(
      await advising.addEssayComment({
        studentId: student.id,
        essayVersionId: v2,
        body: "The ending works now.",
      }),
    );
    const mine = await visibleTo(advisor);
    expect(mine).toHaveLength(2);
    expect(mine.every((c) => c.authorName === "Essay Advisor" && c.authorId === advisor.id)).toBe(
      true,
    );
    expect(mine.find((c) => c.essayVersionId === v1)!.body).toBe("Tighten the opening paragraph.");

    const rec = await getAdvisorStudent(advisor.id, student.id);
    const e = rec!.essays.find((x) => x.id === essayId)!;
    expect(e.latest!.id).toBe(v2);
    expect(e.comments.map((c) => c.versionNumber).sort()).toEqual([1, 2]);

    // A second advisor connected to the same student, without the essay, sees none of them.
    expect(await visibleTo(otherAdvisor)).toEqual([]);
  });

  it("the advisor cannot comment on an unshared essay, another student's essay, or as someone else", async () => {
    as(advisor);
    expect(
      (
        await advising.addEssayComment({
          studentId: student.id,
          essayVersionId: privateVersion,
          body: "Not shared",
        })
      ).ok,
    ).toBe(false);
    await expect(
      insertAs(advisor, { essayId: privateEssay, versionId: privateVersion }),
    ).rejects.toThrow();
    // A shared essay id paired with a version of a different essay breaks the composite key.
    await expect(insertAs(advisor, { essayId, versionId: privateVersion })).rejects.toThrow();
    await expect(
      insertAs(advisor, {
        essayId: otherStudentEssay,
        versionId: otherStudentVersion,
        owner: other,
      }),
    ).rejects.toThrow();
    // Writing a comment under another author's id is refused.
    await expect(
      withUserScope(advisor.id, (tx) =>
        tx.insert(essayVersionComments).values({
          userId: student.id,
          essayId,
          essayVersionId: v2,
          authorId: otherAdvisor.id,
          body: "Spoofed",
        }),
      ),
    ).rejects.toThrow();
    // The student cannot write a comment on their own essay as an advisor would.
    await expect(insertAs(student, { essayId, versionId: v2 })).rejects.toThrow();
  });

  it("the advisor cannot resolve, edit or delete a comment", async () => {
    const [c] = await visibleTo(advisor);
    await withUserScope(advisor.id, (tx) =>
      tx
        .update(essayVersionComments)
        .set({ resolvedAt: new Date(), resolvedBy: advisor.id })
        .where(eq(essayVersionComments.id, c!.id)),
    );
    await expect(
      withUserScope(advisor.id, (tx) =>
        tx
          .update(essayVersionComments)
          .set({ body: "Edited" })
          .where(eq(essayVersionComments.id, c!.id)),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(advisor.id, (tx) =>
        tx.delete(essayVersionComments).where(eq(essayVersionComments.id, c!.id)),
      ),
    ).rejects.toThrow();
    const [after] = await getDb()
      .select()
      .from(essayVersionComments)
      .where(eq(essayVersionComments.id, c!.id));
    expect(after!.resolvedAt).toBeNull();
    expect(after!.body).toBe(c!.body);
  });
});

describe("the student", () => {
  it("reads and resolves comments, and cannot edit or delete them", async () => {
    const rows = await visibleTo(student);
    expect(rows).toHaveLength(2);
    as(student);
    ok(await setEssayCommentResolved({ id: rows[0]!.id, resolved: true }));
    let [r] = await withUserScope(student.id, (tx) =>
      tx.select().from(essayVersionComments).where(eq(essayVersionComments.id, rows[0]!.id)),
    );
    expect(r!.resolvedAt).not.toBeNull();
    expect(r!.resolvedBy).toBe(student.id);
    ok(await setEssayCommentResolved({ id: rows[0]!.id, resolved: false }));
    [r] = await withUserScope(student.id, (tx) =>
      tx.select().from(essayVersionComments).where(eq(essayVersionComments.id, rows[0]!.id)),
    );
    expect(r!.resolvedAt).toBeNull();
    ok(await setEssayCommentResolved({ id: rows[0]!.id, resolved: true }));

    await expect(
      withUserScope(student.id, (tx) =>
        tx
          .update(essayVersionComments)
          .set({ body: "Rewritten by student" })
          .where(eq(essayVersionComments.id, rows[0]!.id)),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(student.id, (tx) =>
        tx.delete(essayVersionComments).where(eq(essayVersionComments.id, rows[0]!.id)),
      ),
    ).rejects.toThrow();
  });

  it("a second student can neither read nor resolve them", async () => {
    expect(await visibleTo(other)).toEqual([]);
    const all = await getDb()
      .select()
      .from(essayVersionComments)
      .where(eq(essayVersionComments.userId, student.id));
    as(other);
    const r = await setEssayCommentResolved({ id: all[1]!.id, resolved: true });
    expect(r.ok).toBe(false);
    const [same] = await getDb()
      .select()
      .from(essayVersionComments)
      .where(eq(essayVersionComments.id, all[1]!.id));
    expect(same!.resolvedAt?.getTime() ?? null).toBe(all[1]!.resolvedAt?.getTime() ?? null);
  });
});

describe("revoking the essay", () => {
  it("hides the comments from the advisor on the next request and keeps them for the student", async () => {
    await shareEssays([]);
    expect(await visibleTo(advisor)).toEqual([]);
    const rec = await getAdvisorStudent(advisor.id, student.id);
    expect(rec!.essays).toEqual([]);
    as(advisor);
    expect(
      (
        await advising.addEssayComment({
          studentId: student.id,
          essayVersionId: v2,
          body: "After revocation",
        })
      ).ok,
    ).toBe(false);
    await expect(insertAs(advisor, { essayId, versionId: v2 })).rejects.toThrow();

    const kept = await visibleTo(student);
    expect(kept).toHaveLength(2);
    expect(kept.every((c) => c.authorName === "Essay Advisor")).toBe(true);

    // Sharing again shows the same comments; nothing was deleted.
    await shareEssays([essayId]);
    expect(await visibleTo(advisor)).toHaveLength(2);
    await shareEssays([]);
  });
});
