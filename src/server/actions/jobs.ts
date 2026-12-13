"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAuditLog, ingestionJobRequests, lawSchools } from "@/db/schema";
import { JOB_REQUEST_JOBS } from "@/db/schema/pilot";
import { getDb } from "@/lib/db/client";
import { assertAdmin } from "@/lib/session";
import { PER_SCHOOL_JOBS as PER_SCHOOL } from "@/ingest/job-queue";
import { safeRedirectPath } from "@/lib/safe-redirect";

const requestSchema = z.object({
  job: z.enum(JOB_REQUEST_JOBS),
  school: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-z0-9-]*$/),
  year: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "Year must look like 2025"),
  forceRefresh: z.boolean(),
  reason: z.string().trim().max(500),
});

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

function back(path: string, msg: { ok?: string; error?: string }): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${new URLSearchParams(msg as Record<string, string>).toString()}`);
}

async function admin(path: string) {
  try {
    return await assertAdmin();
  } catch {
    redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  }
}

/**
 * Queue a data job from the console. It is only a request: the scheduled "Data jobs" workflow or
 * an operator runs it later with `npm run data:queue` (src/ingest/job-queue.ts), never inside
 * this request. Duplicate queued requests for the same job and school are refused.
 */
export async function requestDataJob(fd: FormData): Promise<void> {
  const returnTo = safeRedirectPath(str(fd, "returnTo"), "/admin/jobs");
  const a = await admin(returnTo);
  const p = requestSchema.safeParse({
    job: str(fd, "job"),
    school: str(fd, "school"),
    year: str(fd, "year"),
    forceRefresh: fd.get("forceRefresh") === "on",
    reason: str(fd, "reason"),
  });
  if (!p.success) back(returnTo, { error: p.error.issues[0]?.message ?? "Invalid request." });
  const d = p.data;
  const db = getDb();
  let lawSchoolId: string | null = null;
  if (d.school && PER_SCHOOL.has(d.job)) {
    const [s] = await db
      .select({ id: lawSchools.id })
      .from(lawSchools)
      .where(eq(lawSchools.slug, d.school))
      .limit(1);
    if (!s) back(returnTo, { error: "Unknown school." });
    lawSchoolId = s.id;
  }
  const dupConds = [eq(ingestionJobRequests.job, d.job), eq(ingestionJobRequests.status, "queued")];
  if (lawSchoolId) dupConds.push(eq(ingestionJobRequests.lawSchoolId, lawSchoolId));
  const [dup] = await db
    .select({ id: ingestionJobRequests.id })
    .from(ingestionJobRequests)
    .where(and(...dupConds))
    .limit(1);
  if (dup) back(returnTo, { error: "That job is already queued." });
  const args: Record<string, string | boolean> = {};
  if (d.year && ["aba509", "employment", "bar"].includes(d.job)) args.year = d.year;
  if (d.forceRefresh && ["admissions", "programs"].includes(d.job)) args["force-refresh"] = true;
  const [row] = await db
    .insert(ingestionJobRequests)
    .values({ job: d.job, lawSchoolId, args, reason: d.reason || null, requestedBy: a.id })
    .returning({ id: ingestionJobRequests.id });
  await db.insert(adminAuditLog).values({
    adminId: a.id,
    action: "data_job.request",
    entityTable: "ingestion_job_requests",
    entityId: row!.id,
    details: { job: d.job, school: d.school || null, args, reason: d.reason || null },
  });
  revalidatePath("/admin/jobs");
  back(returnTo, {
    ok: "Queued. It runs when the scheduled Data jobs workflow or an operator next runs npm run data:queue.",
  });
}

export async function cancelDataJob(fd: FormData): Promise<void> {
  const a = await admin("/admin/jobs");
  const id = str(fd, "id");
  if (!z.string().uuid().safeParse(id).success) back("/admin/jobs", { error: "Invalid request." });
  const db = getDb();
  const res = await db
    .update(ingestionJobRequests)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(and(eq(ingestionJobRequests.id, id), eq(ingestionJobRequests.status, "queued")))
    .returning({ id: ingestionJobRequests.id });
  if (!res.length) back("/admin/jobs", { error: "Only a queued job can be cancelled." });
  await db.insert(adminAuditLog).values({
    adminId: a.id,
    action: "data_job.cancel",
    entityTable: "ingestion_job_requests",
    entityId: id,
    details: {},
  });
  revalidatePath("/admin/jobs");
  back("/admin/jobs", { ok: "Cancelled." });
}
