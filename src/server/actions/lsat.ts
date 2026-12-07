"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  applicantTestScores,
  lsatJournalEntries,
  lsatSectionResults,
  lsatStudyPlans,
  lsatStudySessions,
  lsatTargets,
  STUDY_ACTIVITIES,
} from "@/db/schema";
import { withUserScope, type UserTx } from "@/lib/db/user-scope";
import { todayIn } from "@/lib/deadlines";
import { isIsoDate } from "@/lib/lsat/dates";
import {
  ATTEMPT_KINDS,
  ATTEMPT_STATUSES,
  categoryAllowed,
  DIFFICULTIES,
  MISTAKE_KEYS,
  PRIORITY_KEYS,
  SECTION_TYPES,
  TEST_FORMATS,
  WEEKDAYS,
} from "@/lib/lsat/taxonomy";
import {
  attemptRuleError,
  formatChangeError,
  looksLikePastedQuestion,
  sectionRuleError,
} from "@/lib/lsat/validation";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

/*
 * LSAT Center actions. Each one resolves the session itself, validates its input with Zod and
 * writes through withUserScope, so row-level security enforces ownership a second time: a
 * student can never read, change or attach anything to another student's rows.
 */

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .max(max, `Must be ${max} characters or fewer`)
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null));
const isoDate = z.string().refine(isIsoDate, "Choose a valid date");
const optDate = z
  .string()
  .optional()
  .nullable()
  .refine((s) => !s || isIsoDate(s), "Choose a valid date")
  .transform((s) => (s ? s : null));
const optInt = (min: number, max: number, label: string) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), {
      message: `${label} must be a whole number from ${min} to ${max}`,
    });
const optDecimal = (min: number, max: number, label: string) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), {
      message: `${label} must be between ${min} and ${max}`,
    });

const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form and try again.";
const touch = () => revalidatePath("/lsat", "layout");

/** Postgres error code from a driver error (drizzle may wrap it in `cause`). */
function pgCode(err: unknown): string | undefined {
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof e?.code === "string") return e.code;
  if (typeof e?.cause?.code === "string") return e.cause.code;
  return undefined;
}

async function ownAttempt(tx: UserTx, id: string) {
  return (
    await tx
      .select()
      .from(applicantTestScores)
      .where(and(eq(applicantTestScores.id, id), eq(applicantTestScores.test, "lsat")))
      .limit(1)
  )[0];
}

// ── Attempts ────────────────────────────────────────────────────────────────

const attemptSchema = z.object({
  id: uuid.optional(),
  attemptKind: z.enum(ATTEMPT_KINDS),
  testFormat: z.enum(TEST_FORMATS),
  attemptStatus: z.enum(ATTEMPT_STATUSES),
  testDate: isoDate,
  lsatScore: optInt(120, 180, "Scaled score"),
  provider: optText(120),
  testName: optText(120),
  timed: z.boolean().nullable().optional(),
  writingCompleted: z.boolean().nullable().optional(),
  notes: optText(4000),
  verificationSource: optText(200),
  verifiedOn: optDate,
});
export type AttemptInput = z.input<typeof attemptSchema>;

export async function saveAttempt(input: AttemptInput): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = attemptSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  const rule = attemptRuleError(
    {
      kind: d.attemptKind,
      format: d.testFormat,
      status: d.attemptStatus,
      testDate: d.testDate,
      score: d.lsatScore,
    },
    todayIn(),
  );
  if (rule) return fail(rule, "invalid");
  const official = d.attemptKind === "official";
  const values = {
    test: "lsat" as const,
    attemptKind: d.attemptKind,
    testFormat: d.testFormat,
    attemptStatus: d.attemptStatus,
    testDate: d.testDate,
    lsatScore: d.lsatScore,
    isPlanned: d.attemptStatus === "scheduled",
    provider: d.provider,
    testName: d.testName,
    timed: d.timed ?? null,
    writingCompleted: d.writingCompleted ?? null,
    notes: d.notes,
    // Verification fields describe an LSAC score report, so only official attempts keep them.
    verificationSource: official ? d.verificationSource : null,
    verifiedOn: official ? d.verifiedOn : null,
    greVerbal: null,
    greQuant: null,
    greWriting: null,
    mpreScore: null,
  };
  const res = await withUserScope(u.id, async (tx) => {
    if (d.id) {
      const existing = await ownAttempt(tx, d.id);
      if (!existing) return { error: "missing" as const };
      const secs = await tx
        .select({
          id: lsatSectionResults.id,
          position: lsatSectionResults.position,
          sectionType: lsatSectionResults.sectionType,
        })
        .from(lsatSectionResults)
        .where(eq(lsatSectionResults.testScoreId, d.id));
      const conflict = formatChangeError(d.testFormat, secs);
      if (conflict) return { error: "rule" as const, message: conflict };
      await tx
        .update(applicantTestScores)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(applicantTestScores.id, d.id));
      return { id: d.id };
    }
    const [row] = await tx
      .insert(applicantTestScores)
      .values({ ...values, userId: u.id })
      .returning({ id: applicantTestScores.id });
    return { id: row!.id };
  });
  if ("error" in res) {
    if (res.error === "missing") return fail("Attempt not found.", "not_found");
    return fail(res.message ?? "Check the form and try again.", "invalid");
  }
  touch();
  revalidatePath("/profile");
  return ok({ id: res.id });
}

export async function deleteAttempt(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(u.id, async (tx) => {
    const r = await tx
      .delete(applicantTestScores)
      .where(and(eq(applicantTestScores.id, id), eq(applicantTestScores.test, "lsat")))
      .returning({ id: applicantTestScores.id });
    return r.length;
  });
  if (!n) return fail("Attempt not found.", "not_found");
  touch();
  revalidatePath("/profile");
  return ok();
}

// ── Section results ─────────────────────────────────────────────────────────

const sectionSchema = z.object({
  id: uuid.optional(),
  testScoreId: uuid,
  position: z.coerce.number().int("Choose a position").min(1).max(6),
  sectionType: z.enum(SECTION_TYPES),
  questionCount: optInt(1, 40, "Questions"),
  correctCount: optInt(0, 40, "Correct"),
  unansweredCount: optInt(0, 40, "Unanswered"),
  timeSpentMinutes: optInt(0, 240, "Minutes spent"),
  timeSpentSeconds: optInt(0, 59, "Seconds spent"),
  timeLimitMinutes: optInt(1, 240, "Time limit"),
  completed: z.boolean().default(true),
  difficulty: z.enum(DIFFICULTIES).nullable().optional(),
  notes: optText(2000),
});
export type SectionInput = z.input<typeof sectionSchema>;

export async function saveSection(input: SectionInput): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = sectionSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  if (looksLikePastedQuestion(d.notes))
    return fail("Notes look like pasted test questions. Use your own words.", "invalid");
  const spent =
    d.timeSpentMinutes === null && d.timeSpentSeconds === null
      ? null
      : (d.timeSpentMinutes ?? 0) * 60 + (d.timeSpentSeconds ?? 0);
  try {
    const res = await withUserScope(u.id, async (tx) => {
      // RLS returns nothing for another student's attempt, so this is also the ownership check.
      const attempt = await ownAttempt(tx, d.testScoreId);
      if (!attempt) return { error: "missing" as const };
      const existing = await tx
        .select({
          id: lsatSectionResults.id,
          position: lsatSectionResults.position,
          sectionType: lsatSectionResults.sectionType,
        })
        .from(lsatSectionResults)
        .where(eq(lsatSectionResults.testScoreId, d.testScoreId));
      if (d.id && !existing.some((e) => e.id === d.id)) return { error: "missing" as const };
      const rule = sectionRuleError(attempt.testFormat, d, existing, d.id);
      if (rule) return { error: "rule" as const, message: rule };
      const values = {
        position: d.position,
        sectionType: d.sectionType,
        questionCount: d.questionCount,
        correctCount: d.correctCount,
        unansweredCount: d.unansweredCount,
        timeSpentSeconds: spent,
        timeLimitSeconds: d.timeLimitMinutes === null ? null : d.timeLimitMinutes * 60,
        completed: d.completed,
        difficulty: d.difficulty ?? null,
        notes: d.notes,
      };
      if (d.id) {
        await tx
          .update(lsatSectionResults)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(lsatSectionResults.id, d.id));
        return { id: d.id };
      }
      const [row] = await tx
        .insert(lsatSectionResults)
        .values({ ...values, userId: u.id, testScoreId: d.testScoreId })
        .returning({ id: lsatSectionResults.id });
      return { id: row!.id };
    });
    if ("error" in res) {
      if (res.error === "missing") return fail("Attempt or section not found.", "not_found");
      return fail(res.message ?? "Check the form and try again.", "invalid");
    }
    touch();
    return ok({ id: res.id });
  } catch (err) {
    const code = pgCode(err);
    if (code === "23505") return fail("There is already a section in that position.", "invalid");
    if (code === "42501") return fail("Attempt not found.", "not_found");
    if (code === "23514") return fail("Check the section's numbers and try again.", "invalid");
    throw err;
  }
}

export async function deleteSection(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(lsatSectionResults)
          .where(eq(lsatSectionResults.id, id))
          .returning({ id: lsatSectionResults.id })
      ).length,
  );
  if (!n) return fail("Section not found.", "not_found");
  touch();
  return ok();
}

// ── Target ──────────────────────────────────────────────────────────────────

const targetSchema = z.object({
  targetScore: optInt(120, 180, "Target score"),
  targetTestDate: optDate,
  baselineScore: optInt(120, 180, "Baseline score"),
  weeklyHours: optDecimal(0, 80, "Weekly hours"),
  preferredDays: z.array(z.enum(WEEKDAYS)).max(7).default([]),
  priorities: z
    .array(z.string().refine((k) => PRIORITY_KEYS.has(k), "Unknown priority"))
    .max(8)
    .default([]),
  notes: optText(2000),
});
export type TargetInput = z.input<typeof targetSchema>;

export async function saveTarget(input: TargetInput): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = targetSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  const values = {
    ...d,
    weeklyHours: d.weeklyHours === null ? null : Math.round(d.weeklyHours * 10) / 10,
    preferredDays: WEEKDAYS.filter((w) => d.preferredDays.includes(w)),
    priorities: [...new Set(d.priorities)],
    updatedAt: new Date(),
  };
  await withUserScope(u.id, (tx) =>
    tx
      .insert(lsatTargets)
      .values({ userId: u.id, ...values })
      .onConflictDoUpdate({ target: lsatTargets.userId, set: values }),
  );
  touch();
  return ok();
}

export async function clearTarget(): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  await withUserScope(u.id, (tx) => tx.delete(lsatTargets).where(eq(lsatTargets.userId, u.id)));
  touch();
  return ok();
}

// ── Study plans ─────────────────────────────────────────────────────────────

const planSchema = z
  .object({
    id: uuid.optional(),
    name: z.string().trim().min(1, "Name the plan").max(120),
    startsOn: isoDate,
    endsOn: optDate,
    weeklyMinutesGoal: optInt(0, 4800, "Weekly goal (minutes)"),
    notes: optText(2000),
  })
  .refine((p) => !p.endsOn || p.endsOn >= p.startsOn, {
    message: "The end date must be on or after the start date.",
  });
export type PlanInput = z.input<typeof planSchema>;

export async function savePlan(input: PlanInput): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = planSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const { id, ...d } = p.data;
  const saved = await withUserScope(u.id, async (tx) => {
    if (id)
      return (
        (
          await tx
            .update(lsatStudyPlans)
            .set({ ...d, updatedAt: new Date() })
            .where(eq(lsatStudyPlans.id, id))
            .returning({ id: lsatStudyPlans.id })
        )[0]?.id ?? null
      );
    return (
      await tx
        .insert(lsatStudyPlans)
        .values({ ...d, userId: u.id })
        .returning({ id: lsatStudyPlans.id })
    )[0]!.id;
  });
  if (!saved) return fail("Plan not found.", "not_found");
  touch();
  return ok({ id: saved });
}

export async function setPlanStatus(input: {
  id: string;
  status: "active" | "archived";
}): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ id: uuid, status: z.enum(["active", "archived"]) }).safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(lsatStudyPlans)
          .set({ status: p.data.status, updatedAt: new Date() })
          .where(eq(lsatStudyPlans.id, p.data.id))
          .returning({ id: lsatStudyPlans.id })
      ).length,
  );
  if (!n) return fail("Plan not found.", "not_found");
  touch();
  return ok();
}

export async function deletePlan(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  // Sessions in the plan are kept (their plan link is cleared by the foreign key).
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(lsatStudyPlans)
          .where(eq(lsatStudyPlans.id, id))
          .returning({ id: lsatStudyPlans.id })
      ).length,
  );
  if (!n) return fail("Plan not found.", "not_found");
  touch();
  return ok();
}

// ── Study sessions ──────────────────────────────────────────────────────────

const sessionSchema = z.object({
  id: uuid.optional(),
  scheduledOn: isoDate,
  activity: z.enum(STUDY_ACTIVITIES),
  sectionType: z.enum(SECTION_TYPES).nullable().optional(),
  plannedMinutes: optInt(0, 960, "Planned minutes"),
  planId: uuid.nullable().optional(),
  testScoreId: uuid.nullable().optional(),
  notes: optText(2000),
});
export type SessionInput = z.input<typeof sessionSchema>;

async function linksExist(tx: UserTx, planId?: string | null, testScoreId?: string | null) {
  if (planId) {
    const pl = await tx
      .select({ id: lsatStudyPlans.id })
      .from(lsatStudyPlans)
      .where(eq(lsatStudyPlans.id, planId))
      .limit(1);
    if (!pl[0]) return false;
  }
  if (testScoreId && !(await ownAttempt(tx, testScoreId))) return false;
  return true;
}

export async function saveSession(input: SessionInput): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = sessionSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const { id, ...d } = p.data;
  const values = {
    ...d,
    sectionType: d.sectionType ?? null,
    planId: d.planId ?? null,
    testScoreId: d.testScoreId ?? null,
  };
  try {
    const saved = await withUserScope(u.id, async (tx) => {
      if (!(await linksExist(tx, values.planId, values.testScoreId))) return null;
      if (id)
        return (
          (
            await tx
              .update(lsatStudySessions)
              .set({ ...values, updatedAt: new Date() })
              .where(eq(lsatStudySessions.id, id))
              .returning({ id: lsatStudySessions.id })
          )[0]?.id ?? null
        );
      return (
        await tx
          .insert(lsatStudySessions)
          .values({ ...values, userId: u.id })
          .returning({ id: lsatStudySessions.id })
      )[0]!.id;
    });
    if (!saved) return fail("Session, plan or attempt not found.", "not_found");
    touch();
    return ok({ id: saved });
  } catch (err) {
    if (pgCode(err) === "42501") return fail("Plan or attempt not found.", "not_found");
    throw err;
  }
}

export async function completeSession(input: {
  id: string;
  actualMinutes?: string | number | null;
}): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z
    .object({ id: uuid, actualMinutes: optInt(0, 960, "Minutes studied") })
    .safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(lsatStudySessions)
          .set({
            status: "completed",
            actualMinutes: p.data.actualMinutes,
            completedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(lsatStudySessions.id, p.data.id))
          .returning({ id: lsatStudySessions.id })
      ).length,
  );
  if (!n) return fail("Session not found.", "not_found");
  touch();
  return ok();
}

export async function setSessionStatus(input: {
  id: string;
  status: "missed" | "skipped" | "planned";
}): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z
    .object({ id: uuid, status: z.enum(["missed", "skipped", "planned"]) })
    .safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const res = await withUserScope(u.id, async (tx) => {
    const s = (
      await tx
        .select({ status: lsatStudySessions.status })
        .from(lsatStudySessions)
        .where(eq(lsatStudySessions.id, p.data.id))
        .limit(1)
    )[0];
    if (!s) return "missing" as const;
    if (s.status === "rescheduled") return "moved" as const;
    await tx
      .update(lsatStudySessions)
      .set({
        status: p.data.status,
        ...(p.data.status === "planned" ? { completedAt: null, actualMinutes: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(lsatStudySessions.id, p.data.id));
    return "ok" as const;
  });
  if (res === "missing") return fail("Session not found.", "not_found");
  if (res === "moved")
    return fail("This session was rescheduled. Update the new session instead.", "invalid");
  touch();
  return ok();
}

/**
 * Move a session to a new date: a new planned session is created that points back at the old
 * one (`rescheduled_from_id`), and the old one is marked "rescheduled" so history is kept.
 */
export async function rescheduleSession(input: {
  id: string;
  newDate: string;
}): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ id: uuid, newDate: isoDate }).safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const res = await withUserScope(u.id, async (tx) => {
    const old = (
      await tx.select().from(lsatStudySessions).where(eq(lsatStudySessions.id, p.data.id)).limit(1)
    )[0];
    if (!old) return { error: "Session not found.", code: "not_found" as const };
    if (old.status === "completed" || old.status === "rescheduled")
      return {
        error: `A ${old.status} session cannot be rescheduled.`,
        code: "invalid" as const,
      };
    if (old.scheduledOn === p.data.newDate)
      return { error: "Choose a different date.", code: "invalid" as const };
    const [row] = await tx
      .insert(lsatStudySessions)
      .values({
        userId: u.id,
        planId: old.planId,
        scheduledOn: p.data.newDate,
        activity: old.activity,
        sectionType: old.sectionType,
        plannedMinutes: old.plannedMinutes,
        testScoreId: old.testScoreId,
        notes: old.notes,
        status: "planned",
        rescheduledFromId: old.id,
      })
      .returning({ id: lsatStudySessions.id });
    await tx
      .update(lsatStudySessions)
      .set({ status: "rescheduled", updatedAt: new Date() })
      .where(eq(lsatStudySessions.id, old.id));
    return { id: row!.id };
  });
  if (res.error) return fail(res.error, res.code);
  touch();
  return ok({ id: res.id! });
}

export async function deleteSession(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(lsatStudySessions)
          .where(eq(lsatStudySessions.id, id))
          .returning({ id: lsatStudySessions.id })
      ).length,
  );
  if (!n) return fail("Session not found.", "not_found");
  touch();
  return ok();
}

// ── Wrong-answer journal ────────────────────────────────────────────────────

const journalSchema = z
  .object({
    id: uuid.optional(),
    entryDate: isoDate,
    testScoreId: uuid.nullable().optional(),
    testName: optText(120),
    sectionType: z.enum(SECTION_TYPES),
    questionNumber: optInt(1, 40, "Question number"),
    questionCategory: optText(40),
    mistakeType: optText(40),
    whyChosen: optText(2000),
    correctReasoning: optText(2000),
    lesson: optText(1000),
    reviewOn: optDate,
  })
  .refine((j) => !j.questionCategory || categoryAllowed(j.sectionType, j.questionCategory), {
    message: "Choose a question category that belongs to this section.",
  })
  .refine((j) => !j.mistakeType || MISTAKE_KEYS.has(j.mistakeType), {
    message: "Choose a mistake type from the list.",
  })
  .refine(
    (j) =>
      ![j.whyChosen, j.correctReasoning, j.lesson, j.testName].some((t) =>
        looksLikePastedQuestion(t),
      ),
    {
      message:
        "This looks like pasted question text or answer choices. Describe your reasoning in your own words instead.",
    },
  );
export type JournalInput = z.input<typeof journalSchema>;

export async function saveJournalEntry(input: JournalInput): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = journalSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const { id, ...d } = p.data;
  const values = { ...d, testScoreId: d.testScoreId ?? null };
  try {
    const saved = await withUserScope(u.id, async (tx) => {
      if (values.testScoreId && !(await ownAttempt(tx, values.testScoreId))) return null;
      if (id)
        return (
          (
            await tx
              .update(lsatJournalEntries)
              .set({ ...values, updatedAt: new Date() })
              .where(eq(lsatJournalEntries.id, id))
              .returning({ id: lsatJournalEntries.id })
          )[0]?.id ?? null
        );
      return (
        await tx
          .insert(lsatJournalEntries)
          .values({ ...values, userId: u.id })
          .returning({ id: lsatJournalEntries.id })
      )[0]!.id;
    });
    if (!saved) return fail("Entry or attempt not found.", "not_found");
    touch();
    return ok({ id: saved });
  } catch (err) {
    if (pgCode(err) === "42501") return fail("Attempt not found.", "not_found");
    throw err;
  }
}

export async function setJournalReviewed(input: {
  id: string;
  reviewed: boolean;
}): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ id: uuid, reviewed: z.boolean() }).safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(lsatJournalEntries)
          .set({
            reviewed: p.data.reviewed,
            lastReviewedAt: p.data.reviewed ? new Date() : null,
            updatedAt: new Date(),
          })
          .where(eq(lsatJournalEntries.id, p.data.id))
          .returning({ id: lsatJournalEntries.id })
      ).length,
  );
  if (!n) return fail("Entry not found.", "not_found");
  touch();
  return ok();
}

export async function setJournalReviewDate(input: {
  id: string;
  reviewOn: string | null;
}): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ id: uuid, reviewOn: optDate }).safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(lsatJournalEntries)
          .set({ reviewOn: p.data.reviewOn, updatedAt: new Date() })
          .where(eq(lsatJournalEntries.id, p.data.id))
          .returning({ id: lsatJournalEntries.id })
      ).length,
  );
  if (!n) return fail("Entry not found.", "not_found");
  touch();
  return ok();
}

export async function deleteJournalEntry(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(lsatJournalEntries)
          .where(eq(lsatJournalEntries.id, id))
          .returning({ id: lsatJournalEntries.id })
      ).length,
  );
  if (!n) return fail("Entry not found.", "not_found");
  touch();
  return ok();
}
