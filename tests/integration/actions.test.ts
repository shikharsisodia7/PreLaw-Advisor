import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  applicationChecklistItems,
  applications,
  candidateChanges,
  userEssays,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { createSchool, createUser } from "./helpers";

// The session is the only identity source for server actions; tests control it here.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { and: andFn, eq: eqFn } = await import("drizzle-orm");
  const getSessionUser = async () => session.current;
  const isAdminUser = async (id: string) =>
    (
      await db()
        .select()
        .from(roles)
        .where(andFn(eqFn(roles.userId, id), eqFn(roles.role, "admin")))
    ).length > 0;
  return {
    getSessionUser,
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

const {
  createApplication,
  updateApplication,
  setChecklistStatus,
  addChecklistItem,
  deleteApplication,
  saveDecision,
  addScholarshipOffer,
} = await import("@/server/actions/applications");
const { saveEssay, saveEssayVersion, setEssayApplicationLink, saveRecommender, assignRecommender } =
  await import("@/server/actions/workspace");
const { toggleSavedSchool } = await import("@/server/actions/saved");
const { approveChange, rejectChange, createOverride } = await import("@/server/actions/admin");

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;
let school: Awaited<ReturnType<typeof createSchool>>;
let appId: string;
let itemId: string;
let essayId: string;

beforeAll(async () => {
  A = await createUser("actions-a");
  B = await createUser("actions-b");
  school = await createSchool();
});
beforeEach(() => {
  session.current = null;
});
afterAll(async () => {
  await getPool().end();
});

describe("server actions: happy paths", () => {
  it("creates an application (and saves the school) for the signed-in user", async () => {
    session.current = A;
    const res = await createApplication({
      slug: school.slug,
      cycle: "2026-2027",
      track: "full_time",
    });
    expect(res.ok).toBe(true);
    appId = (res as { data: { id: string } }).data.id;
    const items = await withUserScope(A.id, (tx) =>
      tx
        .select()
        .from(applicationChecklistItems)
        .where(eq(applicationChecklistItems.applicationId, appId)),
    );
    expect(items.map((i) => i.requirementKey)).toContain("confirm-instructions");
    const again = await createApplication({
      slug: school.slug,
      cycle: "2026-2027",
      track: "full_time",
    });
    expect((again as { data: { id: string } }).data.id).toBe(appId);
  });
  it("manages checklist, essays, recommenders, decisions and offers", async () => {
    session.current = A;
    expect((await addChecklistItem({ applicationId: appId, title: "Order transcripts" })).ok).toBe(
      true,
    );
    itemId = (
      await withUserScope(A.id, (tx) =>
        tx
          .select()
          .from(applicationChecklistItems)
          .where(eq(applicationChecklistItems.title, "Order transcripts")),
      )
    )[0]!.id;
    expect((await setChecklistStatus({ id: itemId, status: "complete" })).ok).toBe(true);
    const e = await saveEssay({ title: "Master PS", kind: "personal_statement" });
    essayId = (e as { data: { id: string } }).data.id;
    expect((await saveEssayVersion({ essayId, content: "One two three." })).ok).toBe(true);
    const v2 = await saveEssayVersion({ essayId, content: "One two three four." });
    expect((v2 as { data: { versionNumber: number } }).data.versionNumber).toBe(2);
    expect((await setEssayApplicationLink({ essayId, applicationId: appId, link: true })).ok).toBe(
      true,
    );
    const r = await saveRecommender({ name: "Prof. Example", status: "requested" });
    expect(
      (
        await assignRecommender({
          recommenderId: (r as { data: { id: string } }).data.id,
          applicationId: appId,
          assigned: true,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await saveDecision({
          applicationId: appId,
          outcome: "admitted",
          decisionDate: "2027-02-01",
          depositPaid: false,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await addScholarshipOffer({
          applicationId: appId,
          type: "merit",
          annualAmount: 20000,
          years: 3,
          isConditional: false,
        })
      ).ok,
    ).toBe(true);
    const app = (
      await withUserScope(A.id, (tx) =>
        tx.select().from(applications).where(eq(applications.id, appId)),
      )
    )[0]!;
    expect(app.status).toBe("admitted");
  });
  it("rejects invalid input", async () => {
    session.current = A;
    expect((await saveRecommender({ name: "", status: "planned" })).ok).toBe(false);
    expect(
      (
        await addScholarshipOffer({
          applicationId: appId,
          type: "merit",
          annualAmount: -5,
          years: 3,
          isConditional: false,
        })
      ).ok,
    ).toBe(false);
  });
});

describe("server actions: authorization (negative tests)", () => {
  it("requires a session", async () => {
    session.current = null;
    const r = await createApplication({
      slug: school.slug,
      cycle: "2026-2027",
      track: "full_time",
    });
    expect(r).toMatchObject({ ok: false, code: "unauthenticated" });
    expect((await toggleSavedSchool(school.slug)).ok).toBe(false);
  });
  it("prevents user B from reading or changing user A's records by id", async () => {
    session.current = B;
    expect(
      await updateApplication({
        id: appId,
        status: "withdrawn",
        earlyDecision: false,
        feeWaived: false,
        feePaid: false,
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(await setChecklistStatus({ id: itemId, status: "not_started" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await addChecklistItem({ applicationId: appId, title: "inject" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await saveEssay({ id: essayId, title: "stolen", kind: "other" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await saveEssayVersion({ essayId, content: "overwrite" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(
      await setEssayApplicationLink({ essayId, applicationId: appId, link: true }),
    ).toMatchObject({ ok: false });
    expect(
      await saveDecision({ applicationId: appId, outcome: "rejected", depositPaid: false }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await addScholarshipOffer({
        applicationId: appId,
        type: "merit",
        annualAmount: 1,
        years: 1,
        isConditional: false,
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    await deleteApplication(appId); // must be a no-op for B
    session.current = A;
    const app = (
      await withUserScope(A.id, (tx) =>
        tx.select().from(applications).where(eq(applications.id, appId)),
      )
    )[0];
    expect(app?.status).toBe("admitted");
    const essay = (
      await withUserScope(A.id, (tx) =>
        tx.select().from(userEssays).where(eq(userEssays.id, essayId)),
      )
    )[0];
    expect(essay?.title).toBe("Master PS");
  });
  it("blocks non-admins from admin actions and allows admins", async () => {
    const [cand] = await getDb()
      .insert(candidateChanges)
      .values({
        lawSchoolId: school.id,
        entityTable: "law_schools",
        entityKey: { id: school.id },
        field: "city",
        oldValue: "Test City",
        newValue: "New City",
        validationPassed: true,
        status: "pending",
      })
      .returning();
    session.current = A;
    expect(await approveChange(cand!.id, "")).toMatchObject({ ok: false });
    expect(
      await createOverride({
        entityTable: "law_schools",
        entityId: school.id,
        field: "city",
        value: "X",
        valueType: "text",
        reason: "because",
        sourceUrl: "https://example.edu",
        allowAutoReplace: false,
      }),
    ).toMatchObject({ ok: false });
    await getDb().insert(userRoles).values({ userId: B.id, role: "admin" });
    session.current = B;
    expect(await rejectChange(cand!.id, "")).toMatchObject({ ok: false }); // reason required
    expect((await approveChange(cand!.id, "confirmed on official site")).ok).toBe(true);
    const s = await getDb().query.lawSchools.findFirst({
      where: (t, { eq: e }) => e(t.id, school.id),
    });
    expect(s?.city).toBe("New City");
  });
});
