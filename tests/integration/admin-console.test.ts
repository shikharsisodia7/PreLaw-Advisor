import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import {
  adminAuditLog,
  candidateChanges,
  ingestionErrors,
  ingestionRuns,
  issueReports,
  recordRevisions,
  userRoles,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { createSchool, createUser } from "./helpers";

type User = { id: string; email: string; name: string; emailVerified: boolean };

// The session is the only identity source; tests control it here.
const session = vi.hoisted(() => ({ current: null as null | User }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("not-found");
  },
}));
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
  const checkAdmin = async () =>
    session.current && (await isAdminUser(session.current.id))
      ? { ok: true, user: session.current }
      : { ok: false, reason: session.current ? "forbidden" : "unauthenticated" };
  return {
    getSessionUser: async () => session.current,
    checkAdmin,
    assertAdmin: async () => {
      const res = await checkAdmin();
      if (!res.ok) throw new Error("Not authorized");
      return session.current;
    },
    requireAdminPage: async () => {
      const res = await checkAdmin();
      if (!res.ok) throw new Error("not-found");
      return session.current;
    },
  };
});

const { grantUserRole, revokeUserRole } = await import("@/server/actions/users");
const { searchUsers } = await import("@/server/admin-users");
const { listProblems, problemCounts, PROBLEM_KINDS } = await import("@/server/admin-problems");
const { listRevisions, REVISION_PAGE_SIZE } = await import("@/server/admin-revisions");
const { GET: exportGet } = await import("@/app/api/admin/export/[dataset]/route");

let admin: User;
let student: User;

async function rolesOf(userId: string) {
  const rows = await getDb()
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  return rows.map((r) => r.role).sort();
}

async function auditFor(userId: string) {
  return getDb()
    .select()
    .from(adminAuditLog)
    .where(and(eq(adminAuditLog.entityTable, "user_roles"), eq(adminAuditLog.entityId, userId)));
}

beforeAll(async () => {
  admin = await createUser("console-admin");
  student = await createUser("console-student");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin", grantedBy: "test" });
});

beforeEach(() => {
  session.current = admin;
});

describe("user administration", () => {
  it("grants and revokes the data-reviewer and admin roles, logging each change", async () => {
    expect(await grantUserRole({ userId: student.id, role: "data_reviewer" })).toEqual({
      ok: true,
    });
    expect(await grantUserRole({ userId: student.id, role: "admin" })).toMatchObject({ ok: true });
    expect(await rolesOf(student.id)).toEqual(["admin", "data_reviewer"]);

    expect(await revokeUserRole({ userId: student.id, role: "admin" })).toMatchObject({
      ok: true,
    });
    expect(await revokeUserRole({ userId: student.id, role: "data_reviewer" })).toMatchObject({
      ok: true,
    });
    expect(await rolesOf(student.id)).toEqual([]);

    const log = await auditFor(student.id);
    expect(log.map((l) => `${l.action}:${(l.details as { role: string }).role}`).sort()).toEqual([
      "role_granted:admin",
      "role_granted:data_reviewer",
      "role_revoked:admin",
      "role_revoked:data_reviewer",
    ]);
    expect(log.every((l) => l.adminId === admin.id)).toBe(true);
    expect(log.every((l) => (l.details as { email: string }).email === student.email)).toBe(true);
  });

  it("records the granting administrator on the role", async () => {
    await grantUserRole({ userId: student.id, role: "data_reviewer" });
    const [row] = await getDb().select().from(userRoles).where(eq(userRoles.userId, student.id));
    expect(row?.grantedBy).toBe(admin.id);
    await revokeUserRole({ userId: student.id, role: "data_reviewer" });
  });

  it("logs nothing when the role is already in that state", async () => {
    const before = (await auditFor(student.id)).length;
    await revokeUserRole({ userId: student.id, role: "data_reviewer" });
    await grantUserRole({ userId: student.id, role: "data_reviewer" });
    await grantUserRole({ userId: student.id, role: "data_reviewer" });
    expect((await auditFor(student.id)).length).toBe(before + 1);
    await revokeUserRole({ userId: student.id, role: "data_reviewer" });
  });

  it("does not let an administrator revoke their own admin role", async () => {
    const res = await revokeUserRole({ userId: admin.id, role: "admin" });
    expect(res).toMatchObject({ ok: false, code: "invalid" });
    expect(await rolesOf(admin.id)).toContain("admin");
    expect(await auditFor(admin.id)).toHaveLength(0);
  });

  it("lets another administrator revoke an admin role", async () => {
    const other = await createUser("console-other-admin");
    await getDb().insert(userRoles).values({ userId: other.id, role: "admin", grantedBy: "test" });
    expect(await revokeUserRole({ userId: other.id, role: "admin" })).toMatchObject({ ok: true });
    expect(await rolesOf(other.id)).toEqual([]);
  });

  it("refuses non-administrators, including data reviewers, and changes nothing", async () => {
    const reviewer = await createUser("console-reviewer");
    await getDb()
      .insert(userRoles)
      .values({ userId: reviewer.id, role: "data_reviewer", grantedBy: "test" });
    for (const who of [student, reviewer, null]) {
      session.current = who;
      expect(await grantUserRole({ userId: student.id, role: "admin" })).toMatchObject({
        ok: false,
      });
      expect(await revokeUserRole({ userId: admin.id, role: "admin" })).toMatchObject({
        ok: false,
      });
    }
    expect(await rolesOf(student.id)).toEqual([]);
    expect(await rolesOf(admin.id)).toEqual(["admin"]);
  });

  it("rejects unknown users and roles", async () => {
    expect(await grantUserRole({ userId: "no-such-user", role: "admin" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(
      await grantUserRole({ userId: student.id, role: "advisor" as unknown as "admin" }),
    ).toMatchObject({ ok: false, code: "invalid" });
  });

  it("searches by email or name, case-insensitively, with roles", async () => {
    const byEmail = await searchUsers(getDb(), student.email.toUpperCase());
    expect(byEmail.rows.map((r) => r.id)).toEqual([student.id]);
    const byName = await searchUsers(getDb(), "test console-admin");
    expect(byName.rows.find((r) => r.id === admin.id)?.roles).toEqual(["admin"]);
    expect((await searchUsers(getDb(), "%")).total).toBeGreaterThanOrEqual(2);
  });

  it("the users page lists accounts and hides the self-revoke button", async () => {
    const { default: Page } = await import("@/app/admin/users/page");
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ q: "console-admin" }) }),
    );
    expect(html).toContain(admin.email);
    expect(html).toContain("Your own administrator role cannot be revoked here.");
    expect(html).not.toContain("Revoke administrator");
  });
});

describe("pipeline problems", () => {
  let school: Awaited<ReturnType<typeof createSchool>>;
  const ids: Record<string, string> = {};
  const runIds: string[] = [];

  async function run(job: "aba509" | "verify", startedAt: Date, params = {}) {
    const [r] = await getDb()
      .insert(ingestionRuns)
      .values({ job, startedAt, params, status: "partial" })
      .returning();
    runIds.push(r!.id);
    return r!.id;
  }

  // The runs are dated in the future; remove them so later suites see their own runs as latest.
  afterAll(async () => {
    await getDb().delete(ingestionRuns).where(inArray(ingestionRuns.id, runIds));
  });

  async function error(
    runId: string,
    stage: string,
    code: string,
    extra: Partial<typeof ingestionErrors.$inferInsert> = {},
  ) {
    const [e] = await getDb()
      .insert(ingestionErrors)
      .values({
        runId,
        stage,
        code,
        message: `${code} message`,
        lawSchoolId: school.id,
        ...extra,
      })
      .returning();
    return e!.id;
  }

  beforeAll(async () => {
    school = await createSchool();
    // Started in the future so these are the latest runs whatever else the database holds.
    const later = Date.now() + 3_600_000;
    const oldParse = await run("aba509", new Date(later));
    const newParse = await run("aba509", new Date(later + 1000));
    const oldLinks = await run("verify", new Date(later), { argv: ["links"] });
    const newLinks = await run("verify", new Date(later + 1000), { argv: ["links"] });
    ids.oldParse = await error(oldParse, "parse", "no_table");
    ids.parse = await error(newParse, "parse", "no_table", { sourceUrl: "https://x.example/p" });
    ids.resolved = await error(newParse, "parse", "no_table", { resolvedAt: new Date() });
    ids.schema = await error(newParse, "parse", "schema_changed");
    ids.fetch = await error(newParse, "fetch", "http_error");
    ids.oldBroken = await error(oldLinks, "fetch", "broken_source_link");
    ids.broken = await error(newLinks, "fetch", "broken_source_link", {
      sourceUrl: "https://x.example/gone",
      httpStatus: 404,
    });
    ids.blocked = await error(newLinks, "fetch", "source_link_blocked");
  });

  it("lists each kind from the latest runs only, and nothing resolved or unrelated", async () => {
    const byKind = async (k: (typeof PROBLEM_KINDS)[number]) =>
      (await listProblems(getDb(), k)).rows.map((r) => r.id);
    expect(await byKind("broken_link")).toContain(ids.broken);
    expect(await byKind("parser_failure")).toContain(ids.parse);
    expect(await byKind("schema_change")).toContain(ids.schema);
    const all = (await listProblems(getDb(), null)).rows.map((r) => r.id);
    for (const k of ["oldParse", "resolved", "fetch", "oldBroken", "blocked"])
      expect(all, k).not.toContain(ids[k]);
    expect(await byKind("parser_failure")).not.toContain(ids.schema);
  });

  it("returns school, URL, message, run and date for each row", async () => {
    const [row] = (await listProblems(getDb(), "broken_link")).rows.filter(
      (r) => r.id === ids.broken,
    );
    expect(row).toMatchObject({
      kind: "broken_link",
      school: school.name,
      slug: school.slug,
      sourceUrl: "https://x.example/gone",
      httpStatus: 404,
      message: "broken_source_link message",
      job: "verify",
    });
    expect(row?.createdAt).toBeTruthy();
    expect(row?.runId).toBeTruthy();
  });

  it("counts match the lists the overview links to", async () => {
    const counts = await problemCounts(getDb());
    for (const k of PROBLEM_KINDS) expect(counts[k]).toBe((await listProblems(getDb(), k)).total);
  });

  it("the problems page filters by kind", async () => {
    const { default: Page } = await import("@/app/admin/problems/page");
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ kind: "broken_link" }) }),
    );
    expect(html).toContain("https://x.example/gone");
    expect(html).toContain(school.name);
    expect(html).not.toContain("schema_changed message");
  });

  it("the overview links its counts to the problems list", async () => {
    const { default: Page } = await import("@/app/admin/page");
    const html = renderToStaticMarkup(await Page());
    expect(html).toContain('href="/admin/problems?kind=broken_link"');
    expect(html).toContain('href="/admin/problems?kind=parser_failure"');
    expect(html).toContain('href="/admin/problems?kind=schema_change"');
  });
});

describe("revision history", () => {
  let school: Awaited<ReturnType<typeof createSchool>>;

  beforeAll(async () => {
    school = await createSchool();
    const base = Date.now();
    await getDb()
      .insert(recordRevisions)
      .values(
        Array.from({ length: REVISION_PAGE_SIZE + 5 }, (_, i) => ({
          lawSchoolId: school.id,
          entityTable: i % 2 ? "admissions_profiles" : "law_schools",
          entityId: `rev-${i}`,
          field: i % 2 ? "lsat50" : "website",
          oldValue: i,
          newValue: i + 1,
          appliedBy: "ingestion:test",
          appliedAt: new Date(base - i * 1000),
        })),
      );
  });

  it("filters by school, table and field and pages through the results", async () => {
    const page1 = await listRevisions(getDb(), { school: school.slug });
    expect(page1.total).toBe(REVISION_PAGE_SIZE + 5);
    expect(page1.rows).toHaveLength(REVISION_PAGE_SIZE);
    expect(page1.rows[0]?.r.entityId).toBe("rev-0");
    const page2 = await listRevisions(getDb(), { school: school.slug, page: 2 });
    expect(page2.rows).toHaveLength(5);
    expect(page2.rows.at(-1)?.r.entityId).toBe(`rev-${REVISION_PAGE_SIZE + 4}`);

    const byTable = await listRevisions(getDb(), {
      school: school.slug,
      table: "admissions_profiles",
    });
    expect(byTable.total).toBe(27);
    expect(byTable.rows.every((r) => r.r.field === "lsat50")).toBe(true);
    const byField = await listRevisions(getDb(), { school: school.slug, field: "website" });
    expect(byField.total).toBe(28);
    const none = await listRevisions(getDb(), {
      school: school.slug,
      table: "law_schools",
      field: "lsat50",
    });
    expect(none.total).toBe(0);
  });

  it("the revisions page shows the filtered rows and a next-page link", async () => {
    const { default: Page } = await import("@/app/admin/revisions/page");
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ school: school.slug }) }),
    );
    expect(html).toContain("rev-0");
    expect(html).toContain(`href="/admin/revisions?school=${school.slug}&amp;page=2"`);
  });
});

describe("admin exports", () => {
  const FORMULA = '=HYPERLINK("https://evil.example","click")';
  let changeId: string;

  async function get(dataset: string, query = "") {
    const req = new NextRequest(`http://localhost/api/admin/export/${dataset}${query}`);
    return exportGet(req, { params: Promise.resolve({ dataset }) });
  }

  beforeAll(async () => {
    const school = await createSchool();
    await getDb()
      .insert(issueReports)
      .values({
        category: "other",
        description: `${FORMULA}\nsecond line, with a comma`,
        lawSchoolId: school.id,
      });
    const [c] = await getDb()
      .insert(candidateChanges)
      .values({
        lawSchoolId: school.id,
        entityTable: "law_schools",
        entityKey: { id: school.id },
        field: "website",
        newValue: "+cmd",
        validationPassed: false,
        status: "pending",
      })
      .returning();
    changeId = c!.id;
    await getDb()
      .insert(adminAuditLog)
      .values({ adminId: admin.id, action: "@export_test", details: { note: "x" } });
  });

  it.each(["issues", "audit", "changes"])(
    "refuses %s to anyone but an administrator",
    async (d) => {
      session.current = student;
      expect((await get(d)).status).toBe(404);
      session.current = null;
      expect((await get(d)).status).toBe(404);
    },
  );

  it("returns 404 for an unknown dataset", async () => {
    expect((await get("users")).status).toBe(404);
  });

  it("exports issues as escaped, formula-safe CSV", async () => {
    const res = await get("issues", "?format=csv");
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/prelaw-issues-\d{4}-\d{2}-\d{2}\.csv/);
    const body = await res.text();
    expect(body.startsWith('"number","status","category"')).toBe(true);
    expect(body).toContain(
      `"'=HYPERLINK(""https://evil.example"",""click"")\nsecond line, with a comma"`,
    );
  });

  it("exports the review queue with a status filter, in CSV and JSON", async () => {
    const csv = await (await get("changes", "?status=pending")).text();
    expect(csv).toContain(changeId);
    expect(csv).toContain(`"'+cmd"`);
    const approved = await (await get("changes", "?status=approved")).text();
    expect(approved).not.toContain(changeId);
    const json = (await (await get("changes", "?format=json&status=pending")).json()) as {
      id: string;
      new_value: unknown;
    }[];
    expect(json.find((r) => r.id === changeId)?.new_value).toBe("+cmd");
  });

  it("exports the audit log", async () => {
    const csv = await (await get("audit")).text();
    expect(csv).toContain(`"'@export_test"`);
    expect(csv).toContain(admin.email);
    const json = (await (await get("audit", "?format=json")).json()) as { action: string }[];
    expect(json.some((r) => r.action === "@export_test")).toBe(true);
  });
});
