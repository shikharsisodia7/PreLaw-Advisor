import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { adminAuditLog, ingestionJobRequests, ingestionRuns, userRoles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { finishRun, startRun } from "@/ingest/store";
import {
  claimNextJobRequest,
  drainJobQueue,
  finishJobRequest,
  recoverStaleJobRequests,
  type JobExecutor,
} from "@/ingest/job-queue";
import { createSchool, createUser } from "./helpers";

// Admin checks read the session; the test sets who is signed in.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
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
  const checkAdmin = async () => {
    if (!session.current) return { ok: false, reason: "unauthenticated" };
    return (await isAdminUser(session.current.id))
      ? { ok: true, user: session.current }
      : { ok: false, reason: "forbidden" };
  };
  return {
    getSessionUser: async () => session.current,
    checkAdmin,
    assertAdmin: async () => {
      const r = await checkAdmin();
      if (!r.ok) throw new Error("Not authorized");
      return session.current;
    },
  };
});

const { requestDataJob, cancelDataJob } = await import("@/server/actions/jobs");
const { GET: coverageExport } = await import("@/app/api/admin/coverage/route");

const db = () => getDb();

async function queue(values: Partial<typeof ingestionJobRequests.$inferInsert> = {}) {
  const [row] = await db()
    .insert(ingestionJobRequests)
    .values({ job: "verify", ...values })
    .returning();
  return row!;
}
async function request(id: string) {
  return (
    await db().select().from(ingestionJobRequests).where(eq(ingestionJobRequests.id, id))
  )[0]!;
}
/** An executor that records every call and starts a real ingestion run for it. */
function recordingExecutor(behaviour: (job: string) => "ok" | "throw" | "run-failed" = () => "ok") {
  const calls: { job: string; flags: Record<string, string | boolean> }[] = [];
  const execute: JobExecutor = async (job, flags) => {
    calls.push({ job, flags });
    const ctx = await startRun(db(), "verify", { ...flags });
    const b = behaviour(job);
    if (b === "throw") {
      await finishRun(ctx, { fatal: "boom" }, true);
      throw Object.assign(new Error(`ABA file could not be read for ${job}`), {
        runIds: [ctx.runId],
      });
    }
    const status = await finishRun(ctx, {}, b === "run-failed");
    return { runIds: [ctx.runId], failed: status === "failed" };
  };
  return { calls, execute };
}

beforeEach(async () => {
  session.current = null;
  // Requests left by other files must not be claimed by these tests.
  await db()
    .update(ingestionJobRequests)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(inArray(ingestionJobRequests.status, ["queued", "running"]));
});

describe("queued data jobs are executed, not just stored", () => {
  it("runs requests oldest first with only safe flags and records the run", async () => {
    const school = await createSchool();
    const first = await queue({
      job: "aba509",
      lawSchoolId: school.id,
      // An output path and a malformed key must never reach the CLI.
      args: { year: "2025", json: "/etc/passwd", "dry-run": true },
      createdAt: new Date(Date.now() - 60_000),
    });
    const second = await queue({ job: "programs", args: { "force-refresh": true, year: "2025" } });
    const { calls, execute } = recordingExecutor();

    const res = await drainJobQueue(db(), { max: 10, execute });

    expect(calls).toEqual([
      { job: "aba509", flags: { school: school.slug, year: "2025" } },
      { job: "programs", flags: { "force-refresh": true } },
    ]);
    expect(res.processed.map((p) => [p.id, p.status])).toEqual([
      [first.id, "succeeded"],
      [second.id, "succeeded"],
    ]);
    const a = await request(first.id);
    expect(a.status).toBe("succeeded");
    expect(a.startedAt).not.toBeNull();
    expect(a.finishedAt).not.toBeNull();
    expect(a.error).toBeNull();
    const [run] = await db().select().from(ingestionRuns).where(eq(ingestionRuns.id, a.runId!));
    expect(run?.status).toBe("succeeded");
  });

  it("records a thrown error on the request and keeps going", async () => {
    const bad = await queue({ job: "bar", createdAt: new Date(Date.now() - 60_000) });
    const good = await queue({ job: "verify" });
    const { calls, execute } = recordingExecutor((job) => (job === "bar" ? "throw" : "ok"));

    await drainJobQueue(db(), { max: 10, execute });

    expect(calls.map((c) => c.job)).toEqual(["bar", "verify"]);
    const b = await request(bad.id);
    expect(b.status).toBe("failed");
    expect(b.error).toMatch(/ABA file could not be read/);
    expect(b.runId).not.toBeNull();
    expect((await request(good.id)).status).toBe("succeeded");
  });

  it("marks a request failed when its ingestion run failed without throwing", async () => {
    const r = await queue({ job: "verify" });
    const { execute } = recordingExecutor(() => "run-failed");
    await drainJobQueue(db(), { max: 1, execute });
    const row = await request(r.id);
    expect(row.status).toBe("failed");
    expect(row.runId).not.toBeNull();
  });

  it("never runs cancelled, finished or other runners' requests, and honours max", async () => {
    const cancelled = await queue({ status: "cancelled" });
    const done = await queue({ status: "succeeded" });
    const a = await queue({ createdAt: new Date(Date.now() - 3000) });
    const b = await queue({ createdAt: new Date(Date.now() - 2000) });
    const c = await queue({ createdAt: new Date(Date.now() - 1000) });
    const { calls, execute } = recordingExecutor();

    const res = await drainJobQueue(db(), { max: 2, execute });

    expect(calls).toHaveLength(2);
    expect(res.processed.map((p) => p.id)).toEqual([a.id, b.id]);
    expect((await request(c.id)).status).toBe("queued");
    expect((await request(cancelled.id)).status).toBe("cancelled");
    expect((await request(done.id)).status).toBe("succeeded");
  });

  it("two runners at once never execute the same request", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, () => queue().then((r) => r.id)));
    const seen: string[] = [];
    const slow: JobExecutor = async () => {
      await new Promise((r) => setTimeout(r, 25));
      return { runIds: [], failed: false };
    };
    const runner = () =>
      drainJobQueue(db(), {
        max: 10,
        execute: async (job, flags) => {
          const out = await slow(job, flags);
          return out;
        },
      }).then((r) => seen.push(...r.processed.map((p) => p.id)));

    await Promise.all([runner(), runner(), runner()]);

    expect([...seen].sort()).toEqual([...ids].sort());
    expect(new Set(seen).size).toBe(seen.length);
    const rows = await db()
      .select()
      .from(ingestionJobRequests)
      .where(inArray(ingestionJobRequests.id, ids));
    expect(rows.every((r) => r.status === "succeeded")).toBe(true);
  });

  it("fails a request whose runner died, and leaves a fresh running request alone", async () => {
    const stale = await queue({
      status: "running",
      startedAt: new Date(Date.now() - 13 * 3600_000),
    });
    const fresh = await queue({ status: "running", startedAt: new Date(Date.now() - 600_000) });

    expect(await recoverStaleJobRequests(db())).toEqual([stale.id]);

    const s = await request(stale.id);
    expect(s.status).toBe("failed");
    expect(s.error).toMatch(/runner stopped without recording a result/);
    expect((await request(fresh.id)).status).toBe("running");
  });

  it("only a running request can be finished, so a recovered one is not overwritten", async () => {
    const r = await queue();
    const claimed = await claimNextJobRequest(db());
    expect(claimed?.id).toBe(r.id);
    expect((await request(r.id)).status).toBe("running");
    await db()
      .update(ingestionJobRequests)
      .set({ status: "failed", error: "recovered" })
      .where(eq(ingestionJobRequests.id, r.id));
    expect(await finishJobRequest(db(), r.id, { outcome: { runIds: [], failed: false } })).toBe(
      false,
    );
    expect((await request(r.id)).error).toBe("recovered");
  });

  it("a request for a job the runner does not know fails with a reason", async () => {
    // The CHECK constraint refuses unknown jobs; simulate a row written before a job was retired.
    await db().execute(
      sql`alter table ingestion_job_requests drop constraint ingestion_job_requests_job`,
    );
    try {
      const r = await queue({ job: "retired-job" as "verify" });
      const { calls, execute } = recordingExecutor();
      await drainJobQueue(db(), { max: 1, execute });
      expect(calls).toHaveLength(0);
      const row = await request(r.id);
      expect(row.status).toBe("failed");
      expect(row.error).toMatch(/Unknown job/);
      await db().delete(ingestionJobRequests).where(eq(ingestionJobRequests.id, r.id));
    } finally {
      await db().execute(
        sql`alter table ingestion_job_requests add constraint ingestion_job_requests_job check (job in ('aba509','employment','bar','admissions','programs','area-links','verify','coverage'))`,
      );
    }
  });
});

describe("queueing is for administrators only, re-checked on every call", () => {
  async function redirectOf(p: Promise<unknown>): Promise<string> {
    try {
      await p;
    } catch (e) {
      const digest = (e as { digest?: string }).digest ?? "";
      if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2] ?? "";
      throw e;
    }
    throw new Error("expected a redirect");
  }
  const form = (fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return fd;
  };

  it("a signed-out visitor or a non-admin cannot queue or cancel a job", async () => {
    const user = await createUser("jobs-nonadmin");
    const before = (await db().select().from(ingestionJobRequests)).length;
    for (const who of [null, user]) {
      session.current = who;
      expect(
        await redirectOf(requestDataJob(form({ job: "verify", returnTo: "/admin/jobs" }))),
      ).toMatch(/^\/sign-in/);
    }
    expect((await db().select().from(ingestionJobRequests)).length).toBe(before);

    const r = await queue();
    session.current = user;
    expect(await redirectOf(cancelDataJob(form({ id: r.id })))).toMatch(/^\/sign-in/);
    expect((await request(r.id)).status).toBe("queued");
  });

  it("an admin queues a job, it is audited, and a duplicate is refused", async () => {
    const admin = await createUser("jobs-admin");
    await db().insert(userRoles).values({ userId: admin.id, role: "admin" });
    session.current = admin;
    expect(
      await redirectOf(requestDataJob(form({ job: "coverage", returnTo: "/admin/jobs" }))),
    ).toMatch(/ok=/);
    const [row] = await db()
      .select()
      .from(ingestionJobRequests)
      .where(eq(ingestionJobRequests.requestedBy, admin.id));
    expect(row?.status).toBe("queued");
    const audit = await db()
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.entityId, row!.id));
    expect(audit.map((a) => a.action)).toEqual(["data_job.request"]);
    expect(
      await redirectOf(requestDataJob(form({ job: "coverage", returnTo: "/admin/jobs" }))),
    ).toMatch(/error=/);
  });

  it("the coverage export answers 404 to anyone but an admin", async () => {
    const { NextRequest } = await import("next/server");
    const req = () => new NextRequest("http://localhost/api/admin/coverage?format=csv");
    session.current = null;
    expect((await coverageExport(req())).status).toBe(404);
    session.current = await createUser("coverage-nonadmin");
    expect((await coverageExport(req())).status).toBe(404);
  });
});
