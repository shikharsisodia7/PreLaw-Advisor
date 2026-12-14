"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  admissionsDecisions,
  applicationChecklistItems,
  applications,
  applicationStatusHistory,
  lawSchools,
  savedSchools,
  savedSchoolStatusHistory,
  userScholarshipOffers,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { APPLICATION_STATUSES, CHECKLIST_STATUSES, savedStatusForApplication } from "@/lib/status";
import { buildRequirementItems, syncRequirementItems } from "@/server/checklist";
import { ensureCycle } from "@/server/cycles";
import { type ActionResult, fail, ok } from "./result";

const uuid = z.string().uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal("").transform(() => undefined));
const optText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((s) => (s?.trim() ? s.trim() : null));
const money = z
  .union([z.literal(""), z.coerce.number().min(0).max(1_000_000)])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

function user() {
  return getSessionUser();
}

function touch(applicationId?: string) {
  revalidatePath("/applications");
  revalidatePath("/dashboard");
  if (applicationId) revalidatePath(`/applications/${applicationId}`);
}

const createSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(120),
  cycle: z.string().regex(/^\d{4}-\d{4}$/),
  track: z.enum(["full_time", "part_time"]).default("full_time"),
  earlyDecision: z.boolean().default(false),
});

export async function createApplication(
  input: z.input<typeof createSchema>,
): Promise<ActionResult<{ id: string }>> {
  const u = await user();
  if (!u) return fail("Sign in to track applications.", "unauthenticated");
  const p = createSchema.safeParse(input);
  if (!p.success) return fail("Invalid application details.", "invalid");
  const school = (
    await getDb()
      .select({ id: lawSchools.id })
      .from(lawSchools)
      .where(eq(lawSchools.slug, p.data.slug))
      .limit(1)
  )[0];
  if (!school) return fail("Unknown school.", "not_found");
  const cycle = await ensureCycle(p.data.cycle);
  if (!cycle) return fail("Unknown application cycle.", "invalid");
  const items = await buildRequirementItems(school.id, cycle.id, p.data.track);
  const id = await withUserScope(u.id, async (tx) => {
    const existing = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(
        and(
          eq(applications.lawSchoolId, school.id),
          eq(applications.cycleId, cycle.id),
          eq(applications.track, p.data.track),
        ),
      )
      .limit(1);
    if (existing[0]) return existing[0].id;
    const [app] = await tx
      .insert(applications)
      .values({
        userId: u.id,
        lawSchoolId: school.id,
        cycleId: cycle.id,
        track: p.data.track,
        earlyDecision: p.data.earlyDecision,
      })
      .returning({ id: applications.id });
    await tx
      .insert(applicationStatusHistory)
      .values({ userId: u.id, applicationId: app!.id, fromStatus: null, toStatus: "planning" });
    await syncRequirementItems(tx, u.id, app!.id, items);
    // Keep the saved-schools list in sync.
    const saved = (
      await tx.select().from(savedSchools).where(eq(savedSchools.lawSchoolId, school.id)).limit(1)
    )[0];
    if (!saved) {
      const [s] = await tx
        .insert(savedSchools)
        .values({ userId: u.id, lawSchoolId: school.id, status: "applying" })
        .returning({ id: savedSchools.id });
      await tx
        .insert(savedSchoolStatusHistory)
        .values({ userId: u.id, savedSchoolId: s!.id, fromStatus: null, toStatus: "applying" });
    } else if (saved.status === "researching" || saved.status === "considering") {
      await tx
        .update(savedSchools)
        .set({ status: "applying", updatedAt: new Date() })
        .where(eq(savedSchools.id, saved.id));
      await tx.insert(savedSchoolStatusHistory).values({
        userId: u.id,
        savedSchoolId: saved.id,
        fromStatus: saved.status,
        toStatus: "applying",
      });
    }
    return app!.id;
  });
  touch(id);
  revalidatePath("/saved");
  return ok({ id });
}

const updateSchema = z.object({
  id: uuid,
  status: z.enum(APPLICATION_STATUSES),
  earlyDecision: z.boolean(),
  submittedOn: isoDate,
  completedOn: isoDate,
  applicationFee: money,
  feeWaived: z.boolean(),
  feePaid: z.boolean(),
  notes: optText(10_000),
});

export async function updateApplication(
  input: z.input<typeof updateSchema>,
): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = updateSchema.safeParse(input);
  if (!p.success) return fail("Check the highlighted fields.", "invalid");
  const d = p.data;
  const found = await withUserScope(u.id, async (tx) => {
    const cur = (await tx.select().from(applications).where(eq(applications.id, d.id)).limit(1))[0];
    if (!cur) return false;
    await tx
      .update(applications)
      .set({
        status: d.status,
        earlyDecision: d.earlyDecision,
        submittedOn: d.submittedOn ?? null,
        completedOn: d.completedOn ?? null,
        applicationFee: d.applicationFee,
        feeWaived: d.feeWaived,
        feePaid: d.feePaid,
        notes: d.notes,
        updatedAt: new Date(),
      })
      .where(eq(applications.id, d.id));
    if (cur.status !== d.status) {
      await tx
        .insert(applicationStatusHistory)
        .values({ userId: u.id, applicationId: d.id, fromStatus: cur.status, toStatus: d.status });
      const saved = (
        await tx
          .select()
          .from(savedSchools)
          .where(eq(savedSchools.lawSchoolId, cur.lawSchoolId))
          .limit(1)
      )[0];
      const next = savedStatusForApplication(d.status);
      if (saved && saved.status !== next) {
        await tx
          .update(savedSchools)
          .set({ status: next, updatedAt: new Date() })
          .where(eq(savedSchools.id, saved.id));
        await tx.insert(savedSchoolStatusHistory).values({
          userId: u.id,
          savedSchoolId: saved.id,
          fromStatus: saved.status,
          toStatus: next,
        });
      }
    }
    return true;
  });
  if (!found) return fail("Application not found.", "not_found");
  touch(d.id);
  return ok();
}

export async function deleteApplication(id: string): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) => tx.delete(applications).where(eq(applications.id, id)));
  touch();
  return ok();
}

export async function regenerateChecklist(id: string): Promise<ActionResult<{ added: number }>> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const app = await withUserScope(
    u.id,
    async (tx) => (await tx.select().from(applications).where(eq(applications.id, id)).limit(1))[0],
  );
  if (!app) return fail("Application not found.", "not_found");
  const items = await buildRequirementItems(app.lawSchoolId, app.cycleId, app.track);
  const added = await withUserScope(u.id, (tx) => syncRequirementItems(tx, u.id, id, items));
  touch(id);
  return ok({ added });
}

const itemSchema = z.object({
  applicationId: uuid,
  title: z.string().trim().min(1, "Enter a title").max(200),
  description: optText(2000),
  dueDate: isoDate,
});

export async function addChecklistItem(input: z.input<typeof itemSchema>): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = itemSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid item.", "invalid");
  const ok2 = await withUserScope(u.id, async (tx) => {
    const app = (
      await tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.id, p.data.applicationId))
        .limit(1)
    )[0];
    if (!app) return false;
    await tx.insert(applicationChecklistItems).values({
      userId: u.id,
      applicationId: app.id,
      source: "custom",
      title: p.data.title,
      description: p.data.description,
      dueDate: p.data.dueDate ?? null,
      sortOrder: 1000,
    });
    return true;
  });
  if (!ok2) return fail("Application not found.", "not_found");
  touch(p.data.applicationId);
  return ok();
}

const itemStatusSchema = z.object({ id: uuid, status: z.enum(CHECKLIST_STATUSES) });

export async function setChecklistStatus(
  input: z.input<typeof itemStatusSchema>,
): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = itemStatusSchema.safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const row = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(applicationChecklistItems)
          .set({ status: p.data.status, updatedAt: new Date() })
          .where(eq(applicationChecklistItems.id, p.data.id))
          .returning({ app: applicationChecklistItems.applicationId })
      )[0],
  );
  if (!row) return fail("Checklist item not found.", "not_found");
  touch(row.app);
  return ok();
}

export async function deleteChecklistItem(id: string): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const row = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(applicationChecklistItems)
          .where(eq(applicationChecklistItems.id, id))
          .returning({ app: applicationChecklistItems.applicationId })
      )[0],
  );
  if (row) touch(row.app);
  return ok();
}

const decisionSchema = z.object({
  applicationId: uuid,
  outcome: z.enum(["admitted", "rejected", "waitlisted", "deferred", "held", "withdrawn"]),
  decisionDate: isoDate,
  depositDeadline: isoDate,
  depositAmount: money,
  depositPaid: z.boolean(),
  depositPaidOn: isoDate,
  secondDepositDeadline: isoDate,
  secondDepositAmount: money,
  secondDepositPaid: z.boolean().default(false),
  secondDepositPaidOn: isoDate,
  withdrawalDate: isoDate,
  notes: optText(5000),
});

const OUTCOME_TO_STATUS = {
  admitted: "admitted",
  rejected: "rejected",
  waitlisted: "waitlisted",
  deferred: "under_review",
  held: "under_review",
  withdrawn: "withdrawn",
} as const;

export async function saveDecision(input: z.input<typeof decisionSchema>): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = decisionSchema.safeParse(input);
  if (!p.success) return fail("Check the highlighted fields.", "invalid");
  const d = p.data;
  const found = await withUserScope(u.id, async (tx) => {
    const app = (
      await tx.select().from(applications).where(eq(applications.id, d.applicationId)).limit(1)
    )[0];
    if (!app) return false;
    const values = {
      userId: u.id,
      applicationId: d.applicationId,
      outcome: d.outcome,
      decisionDate: d.decisionDate ?? null,
      depositDeadline: d.depositDeadline ?? null,
      depositAmount: d.depositAmount,
      depositPaid: d.depositPaid,
      depositPaidOn: d.depositPaidOn ?? null,
      secondDepositDeadline: d.secondDepositDeadline ?? null,
      secondDepositAmount: d.secondDepositAmount,
      secondDepositPaid: d.secondDepositPaid,
      secondDepositPaidOn: d.secondDepositPaidOn ?? null,
      withdrawalDate: d.withdrawalDate ?? null,
      notes: d.notes,
      updatedAt: new Date(),
    };
    await tx
      .insert(admissionsDecisions)
      .values(values)
      .onConflictDoUpdate({ target: admissionsDecisions.applicationId, set: values });
    let nextStatus: (typeof APPLICATION_STATUSES)[number] = OUTCOME_TO_STATUS[d.outcome];
    if (d.outcome === "admitted" && d.depositPaid) nextStatus = "deposited";
    if (app.status !== nextStatus && app.status !== "attending") {
      await tx
        .update(applications)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(applications.id, app.id));
      await tx.insert(applicationStatusHistory).values({
        userId: u.id,
        applicationId: app.id,
        fromStatus: app.status,
        toStatus: nextStatus,
      });
      const saved = (
        await tx
          .select()
          .from(savedSchools)
          .where(eq(savedSchools.lawSchoolId, app.lawSchoolId))
          .limit(1)
      )[0];
      const sNext = savedStatusForApplication(nextStatus);
      if (saved && saved.status !== sNext) {
        await tx
          .update(savedSchools)
          .set({ status: sNext, updatedAt: new Date() })
          .where(eq(savedSchools.id, saved.id));
        await tx.insert(savedSchoolStatusHistory).values({
          userId: u.id,
          savedSchoolId: saved.id,
          fromStatus: saved.status,
          toStatus: sNext,
        });
      }
    }
    return true;
  });
  if (!found) return fail("Application not found.", "not_found");
  touch(d.applicationId);
  revalidatePath("/costs");
  return ok();
}

const offerSchema = z.object({
  applicationId: uuid,
  name: optText(200),
  type: z.enum(["merit", "need_based", "named", "conditional_merit", "other"]),
  annualAmount: z.coerce.number().min(0).max(500_000),
  years: z.coerce.number().int().min(1).max(6),
  isConditional: z.boolean(),
  conditionDetails: optText(2000),
  renewalConditions: optText(2000),
  offeredOn: isoDate,
  notes: optText(2000),
});

export async function addScholarshipOffer(
  input: z.input<typeof offerSchema>,
): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = offerSchema.safeParse(input);
  if (!p.success) return fail("Enter the scholarship amount and number of years.", "invalid");
  const found = await withUserScope(u.id, async (tx) => {
    const app = (
      await tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.id, p.data.applicationId))
        .limit(1)
    )[0];
    if (!app) return false;
    await tx
      .insert(userScholarshipOffers)
      .values({ ...p.data, userId: u.id, offeredOn: p.data.offeredOn ?? null });
    return true;
  });
  if (!found) return fail("Application not found.", "not_found");
  touch(p.data.applicationId);
  revalidatePath("/costs");
  return ok();
}

export async function deleteScholarshipOffer(id: string): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) =>
    tx.delete(userScholarshipOffers).where(eq(userScholarshipOffers.id, id)),
  );
  touch();
  revalidatePath("/costs");
  return ok();
}

type AppTx = Parameters<Parameters<typeof withUserScope>[1]>[0];

/** Change an application's status, log it, and keep the saved-school status in step. */
async function moveStatus(
  tx: AppTx,
  userId: string,
  app: { id: string; status: (typeof APPLICATION_STATUSES)[number]; lawSchoolId: string },
  next: (typeof APPLICATION_STATUSES)[number],
) {
  if (app.status === next) return;
  await tx
    .update(applications)
    .set({ status: next, updatedAt: new Date() })
    .where(eq(applications.id, app.id));
  await tx.insert(applicationStatusHistory).values({
    userId,
    applicationId: app.id,
    fromStatus: app.status,
    toStatus: next,
  });
  const saved = (
    await tx
      .select()
      .from(savedSchools)
      .where(eq(savedSchools.lawSchoolId, app.lawSchoolId))
      .limit(1)
  )[0];
  const sNext = savedStatusForApplication(next);
  if (saved && saved.status !== sNext) {
    await tx
      .update(savedSchools)
      .set({ status: sNext, updatedAt: new Date() })
      .where(eq(savedSchools.id, saved.id));
    await tx.insert(savedSchoolStatusHistory).values({
      userId,
      savedSchoolId: saved.id,
      fromStatus: saved.status,
      toStatus: sNext,
    });
  }
}

/**
 * Record the final enrollment decision: the student will attend this school. Only an admitted
 * application (admitted or deposited, or with an "admitted" decision on record) can be chosen,
 * and only one at a time. Other applications are left exactly as they are; withdrawing from
 * them is the student's own step with each school.
 */
export async function chooseEnrollment(applicationId: string): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(applicationId).success) return fail("Invalid request.", "invalid");
  const res = await withUserScope(u.id, async (tx) => {
    const app = (
      await tx.select().from(applications).where(eq(applications.id, applicationId)).limit(1)
    )[0];
    if (!app) return "missing" as const;
    const decision = (
      await tx
        .select({ outcome: admissionsDecisions.outcome })
        .from(admissionsDecisions)
        .where(eq(admissionsDecisions.applicationId, app.id))
        .limit(1)
    )[0];
    const admitted =
      ["admitted", "deposited", "attending"].includes(app.status) ||
      decision?.outcome === "admitted";
    if (!admitted) return "not_admitted" as const;
    const other = (
      await tx
        .select({ id: applications.id, school: lawSchools.name })
        .from(applications)
        .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
        .where(and(eq(applications.status, "attending"), ne(applications.id, app.id)))
        .limit(1)
    )[0];
    if (other) return { other: other.school };
    await moveStatus(tx, u.id, app, "attending");
    return "ok" as const;
  });
  if (res === "missing") return fail("Application not found.", "not_found");
  if (res === "not_admitted")
    return fail("Record an admitted decision for this school before choosing it.", "invalid");
  if (typeof res === "object")
    return fail(`You already chose ${res.other}. Undo that choice first.`, "invalid");
  touch(applicationId);
  revalidatePath("/saved");
  revalidatePath("/costs");
  return ok();
}

/** Undo the enrollment choice: back to "deposited" when a deposit is recorded, else "admitted". */
export async function clearEnrollment(applicationId: string): Promise<ActionResult> {
  const u = await user();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!uuid.safeParse(applicationId).success) return fail("Invalid request.", "invalid");
  const found = await withUserScope(u.id, async (tx) => {
    const app = (
      await tx.select().from(applications).where(eq(applications.id, applicationId)).limit(1)
    )[0];
    if (!app) return false;
    if (app.status !== "attending") return true;
    const decision = (
      await tx
        .select({ depositPaid: admissionsDecisions.depositPaid })
        .from(admissionsDecisions)
        .where(eq(admissionsDecisions.applicationId, app.id))
        .limit(1)
    )[0];
    await moveStatus(tx, u.id, app, decision?.depositPaid ? "deposited" : "admitted");
    return true;
  });
  if (!found) return fail("Application not found.", "not_found");
  touch(applicationId);
  revalidatePath("/saved");
  return ok();
}
