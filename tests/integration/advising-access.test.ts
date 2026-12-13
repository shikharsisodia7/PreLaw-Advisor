import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import {
  advisingRelationships,
  advisorProfiles,
  advisorSharingGrants,
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  essayVersions,
  savedSchools,
  userDeadlines,
  userEssays,
  userRoles,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { addDays, DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { createSchool, createUser, ensureTestCycle } from "./helpers";

/*
 * A student's sharing choices decide what an advisor sees, on the very next request: there is
 * no cache between a grant and what the advisor's page reads. Checked three ways after every
 * change: the database itself under the advisor's RLS scope (withUserScope switches to
 * prelaw_app_user), the loader every advisor page uses, and the rendered printouts.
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
    requireUser: async () => {
      if (!session.current) throw new Error("signed out");
      return session.current;
    },
  };
});

const actions = await import("@/server/actions/advising");
const loaders = await import("@/server/advising");
const { default: SummaryPage } = await import("@/app/advisor-portal/students/[id]/print/page");
const { default: ReadinessPage } =
  await import("@/app/advisor-portal/students/[id]/readiness/page");

type U = Awaited<ReturnType<typeof createUser>>;
let student: U, advisor: U, admin: U;
let schoolName: string;
let essayShared: string, essayPrivate: string;
const SOON = () => addDays(todayIn(DEFAULT_TIME_ZONE), 10);

const as = (u: U | null) => {
  session.current = u;
};
const ok = (r: { ok: boolean; error?: string }) => {
  expect(r.error ?? "").toBe("");
  expect(r.ok).toBe(true);
};

async function share(scopes: string[], essays: string[] = []) {
  as(student);
  ok(
    await actions.updateSharing({
      advisorId: advisor.id,
      scopes: scopes as never,
      essays,
      documents: [],
    }),
  );
}

/** Rows of each student table the advisor's own database session can read right now. */
async function rlsCounts() {
  return withUserScope(advisor.id, async (tx) => ({
    profile: (
      await tx.select().from(applicantProfiles).where(eq(applicantProfiles.userId, student.id))
    ).length,
    lsat: (
      await tx.select().from(applicantTestScores).where(eq(applicantTestScores.userId, student.id))
    ).length,
    saved_schools: (await tx.select().from(savedSchools).where(eq(savedSchools.userId, student.id)))
      .length,
    applications: (await tx.select().from(applications).where(eq(applications.userId, student.id)))
      .length,
    deadlines: (await tx.select().from(userDeadlines).where(eq(userDeadlines.userId, student.id)))
      .length,
  }));
}

async function render(page: "summary" | "readiness"): Promise<string> {
  as(advisor);
  const Page = page === "summary" ? SummaryPage : ReadinessPage;
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ id: student.id }) }));
}

beforeAll(async () => {
  student = await createUser("access-student");
  advisor = await createUser("access-advisor");
  admin = await createUser("access-admin");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin" });
  const school = await createSchool();
  schoolName = school.name;
  const cycle =
    (await ensureTestCycle()) ??
    (await getDb().query.admissionsCycles.findFirst({
      where: (t, { eq: e }) => e(t.label, "2026-2027"),
    }));

  as(admin);
  ok(
    await actions.grantAdvisorRole({
      email: advisor.email,
      role: "peer_advisor",
      displayName: "Access Advisor",
    }),
  );
  const [profile] = await getDb()
    .select()
    .from(advisorProfiles)
    .where(eq(advisorProfiles.userId, advisor.id));
  as(student);
  ok(await actions.connectByInviteCode({ code: profile!.inviteCode }));
  const [rel] = await getDb()
    .select()
    .from(advisingRelationships)
    .where(eq(advisingRelationships.studentId, student.id));
  as(advisor);
  ok(await actions.respondToRelationship({ relationshipId: rel!.id, action: "accept" }));

  const ids = await withUserScope(student.id, async (tx) => {
    await tx.insert(applicantProfiles).values({
      userId: student.id,
      fullName: "Profile Name Visible Only With Profile",
      casGpa: 3.81,
    });
    await tx.insert(applicantTestScores).values({
      userId: student.id,
      test: "lsat",
      lsatScore: 171,
      attemptKind: "official",
      testDate: "2026-09-12",
    });
    await tx.insert(savedSchools).values({ userId: student.id, lawSchoolId: school.id });
    const [app] = await tx
      .insert(applications)
      .values({
        userId: student.id,
        lawSchoolId: school.id,
        cycleId: cycle!.id,
        status: "in_progress",
      })
      .returning();
    await tx.insert(applicationChecklistItems).values([
      {
        userId: student.id,
        applicationId: app!.id,
        source: "custom",
        title: "Transcripts",
        status: "complete",
      },
      {
        userId: student.id,
        applicationId: app!.id,
        source: "custom",
        title: "Letters",
        status: "not_started",
      },
    ]);
    await tx
      .insert(userDeadlines)
      .values({
        userId: student.id,
        kind: "final",
        title: "Unique deadline title XYZ",
        dueDate: SOON(),
      });
    const [e1] = await tx
      .insert(userEssays)
      .values({
        userId: student.id,
        title: "Shared personal statement",
        kind: "personal_statement",
      })
      .returning();
    const [e2] = await tx
      .insert(userEssays)
      .values({ userId: student.id, title: "Private diversity essay", kind: "diversity" })
      .returning();
    for (const e of [e1!, e2!])
      await tx.insert(essayVersions).values({
        userId: student.id,
        essayId: e.id,
        versionNumber: 1,
        content: `Body text of ${e.title}`,
        wordCount: 5,
        characterCount: 30,
      });
    return { e1: e1!.id, e2: e2!.id };
  });
  essayShared = ids.e1;
  essayPrivate = ids.e2;

  as(advisor);
  ok(
    await actions.addNote({
      studentId: student.id,
      body: "Private advisor note ABC",
      visibility: "advisor_only",
    }),
  );
  ok(
    await actions.addNote({
      studentId: student.id,
      body: "Shared note for the student DEF",
      visibility: "shared_with_student",
    }),
  );
});
beforeEach(() => as(null));

describe("revoking a scope removes access on the very next request", () => {
  const SCOPES = ["profile", "lsat", "saved_schools", "applications", "deadlines"] as const;
  const loaderField = {
    profile: "profile",
    lsat: "lsat",
    saved_schools: "saved",
    applications: "apps",
    deadlines: "deadlines",
  } as const;

  it.each(SCOPES)("%s: visible while granted, gone at once when revoked", async (scope) => {
    await share([scope]);
    expect((await rlsCounts())[scope]).toBeGreaterThan(0);
    const granted = await loaders.getAdvisorStudent(advisor.id, student.id);
    expect(granted![loaderField[scope]]).not.toBeNull();

    // Revoke by saving the sharing form without it (what the student's page does).
    await share([]);
    const counts = await rlsCounts();
    expect(counts).toEqual({
      profile: 0,
      lsat: 0,
      saved_schools: 0,
      applications: 0,
      deadlines: 0,
    });
    const after = await loaders.getAdvisorStudent(advisor.id, student.id);
    expect(after![loaderField[scope]]).toBeNull();
    const active = await getDb()
      .select()
      .from(advisorSharingGrants)
      .where(
        and(eq(advisorSharingGrants.studentId, student.id), isNull(advisorSharingGrants.revokedAt)),
      );
    expect(active).toEqual([]);
  });

  it("revoking one grant with its own button hides it, and the printout follows", async () => {
    await share(["lsat"], [essayShared]);
    expect(await render("summary")).toContain(">171<");
    const [grant] = await getDb()
      .select()
      .from(advisorSharingGrants)
      .where(
        and(
          eq(advisorSharingGrants.studentId, student.id),
          eq(advisorSharingGrants.scope, "lsat"),
          isNull(advisorSharingGrants.revokedAt),
        ),
      );
    as(student);
    ok(await actions.revokeGrant({ grantId: grant!.id }));
    const html = await render("summary");
    expect(html).not.toContain(">171<");
    expect(html).toContain("Shared personal statement");
    await share([]);
  });
});

describe("printable advising summary and readiness report", () => {
  it("the summary shows shared scopes and leaves every unshared scope out", async () => {
    await share(["applications"], [essayShared]);
    const html = await render("summary");
    // Shared.
    expect(html).toContain(schoolName);
    expect(html).toContain("Shared personal statement");
    expect(html).toContain("Shared note for the student DEF");
    // Not shared: nothing from these tables or items appears.
    expect(html).not.toContain(">171<");
    expect(html).not.toContain("Profile Name Visible Only With Profile");
    expect(html).not.toContain("3.81");
    expect(html).not.toContain("Unique deadline title XYZ");
    expect(html).not.toContain("Private diversity essay");
    // A summary lists shared essays; it never prints essay text, and private notes stay private.
    expect(html).not.toContain("Body text of");
    expect(html).not.toContain("Private advisor note ABC");
    expect(html.match(/Not shared by the student\./g)?.length).toBeGreaterThanOrEqual(4);
    await share([]);
  });

  it("the readiness report shows deadlines and testing only when shared", async () => {
    await share(["deadlines", "lsat"]);
    let html = await render("readiness");
    expect(html).toContain("Unique deadline title XYZ");
    expect(html).toContain("In 10 days");
    expect(html).toContain(">171<");
    expect(html).not.toContain(schoolName);

    await share(["applications"]);
    html = await render("readiness");
    expect(html).toContain(schoolName);
    expect(html).toContain("1 of 2 done · 1 open");
    expect(html).not.toContain("Unique deadline title XYZ");
    expect(html).not.toContain(">171<");
    await share([]);
  });

  it("ending the connection makes both printouts and the record a 404 on the next load", async () => {
    await share(["applications", "lsat"]);
    expect(await render("summary")).toContain(schoolName);
    const [rel] = await getDb()
      .select()
      .from(advisingRelationships)
      .where(
        and(
          eq(advisingRelationships.studentId, student.id),
          eq(advisingRelationships.status, "active"),
        ),
      );
    as(student);
    ok(await actions.respondToRelationship({ relationshipId: rel!.id, action: "end" }));

    expect(await loaders.getAdvisorStudent(advisor.id, student.id)).toBeNull();
    for (const page of ["summary", "readiness"] as const) {
      let digest = "";
      try {
        await render(page);
      } catch (e) {
        digest = String((e as { digest?: string }).digest ?? e);
      }
      expect(digest).toMatch(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    }
    expect(await rlsCounts()).toEqual({
      profile: 0,
      lsat: 0,
      saved_schools: 0,
      applications: 0,
      deadlines: 0,
    });
  });

  it("someone who is not an active advisor gets a 404, not the report", async () => {
    const stranger = await createUser("access-stranger");
    as(stranger);
    let digest = "";
    try {
      await SummaryPage({ params: Promise.resolve({ id: student.id }) });
    } catch (e) {
      digest = String((e as { digest?: string }).digest ?? e);
    }
    expect(digest).toMatch(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    expect(essayPrivate).toBeTruthy();
  });
});
