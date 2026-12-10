"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applications, interviewQuestions, userInterviewAnswers } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope, type UserTx } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

/*
 * Interview preparation. Answers are private (RLS through withUserScope). The question bank is a
 * public table; a student can also write custom questions.
 */

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .max(max, `Must be at most ${max} characters`)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));
const optUuid = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s?.trim() ? s.trim() : null))
  .refine((s) => s === null || uuid.safeParse(s).success, "Invalid id");
const STATUSES = ["not_started", "drafting", "practiced", "confident"] as const;

const answerSchema = z
  .object({
    answerId: optUuid,
    questionId: optUuid,
    customQuestion: optText(500),
    applicationId: optUuid,
    answer: optText(6000),
    notes: optText(3000),
    status: z.enum(STATUSES).default("drafting"),
  })
  .refine((d) => d.answerId || d.questionId || d.customQuestion, {
    message: "Choose a question or write your own",
  });

export type AnswerInput = z.input<typeof answerSchema>;

const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");

async function applicationVisible(tx: UserTx, id: string | null) {
  if (!id) return true;
  // RLS limits this to the student's own applications.
  const [a] = await tx
    .select({ id: applications.id })
    .from(applications)
    .where(eq(applications.id, id))
    .limit(1);
  return !!a;
}

async function questionExists(id: string) {
  const [q] = await getDb()
    .select({ id: interviewQuestions.id })
    .from(interviewQuestions)
    .where(eq(interviewQuestions.id, id))
    .limit(1);
  return !!q;
}

type AnswerData = z.output<typeof answerSchema>;
type AnswerFields = {
  applicationId: string | null;
  answer: string | null;
  notes: string | null;
  status: (typeof STATUSES)[number];
  updatedAt: Date;
};

function answerApplicationFilter(applicationId: string | null) {
  return applicationId
    ? eq(userInterviewAnswers.applicationId, applicationId)
    : isNull(userInterviewAnswers.applicationId);
}

async function updateAnswer(tx: UserTx, answerId: string, d: AnswerData, fields: AnswerFields) {
  const [current] = await tx
    .select({ questionId: userInterviewAnswers.questionId })
    .from(userInterviewAnswers)
    .where(eq(userInterviewAnswers.id, answerId))
    .limit(1);
  if (!current) return { error: "Answer not found." };
  if (current.questionId) {
    const [clash] = await tx
      .select({ id: userInterviewAnswers.id })
      .from(userInterviewAnswers)
      .where(
        and(
          eq(userInterviewAnswers.questionId, current.questionId),
          answerApplicationFilter(d.applicationId),
          sql`${userInterviewAnswers.id} <> ${answerId}`,
        ),
      )
      .limit(1);
    if (clash)
      return { error: "You already have an answer to this question for that application." };
  }
  const [row] = await tx
    .update(userInterviewAnswers)
    .set(d.customQuestion ? { ...fields, customQuestion: d.customQuestion } : fields)
    .where(eq(userInterviewAnswers.id, answerId))
    .returning({ id: userInterviewAnswers.id });
  return row ? { id: row.id } : { error: "Answer not found." };
}

/**
 * Save an answer. With `answerId`, that answer is updated. Otherwise one answer is kept per
 * bank question and application (the general answer has no application); a custom question
 * always creates a new row.
 */
export async function saveInterviewAnswer(
  input: AnswerInput,
): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = answerSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid answer.", "invalid");
  const d = p.data;
  if (!d.answerId && d.questionId && !(await questionExists(d.questionId)))
    return fail("That question was not found.", "not_found");
  const res = await withUserScope(u.id, async (tx) => {
    if (!(await applicationVisible(tx, d.applicationId)))
      return { error: "That application was not found." };
    const fields = {
      applicationId: d.applicationId,
      answer: d.answer,
      notes: d.notes,
      status: d.status,
      updatedAt: new Date(),
    };
    if (d.answerId) return updateAnswer(tx, d.answerId, d, fields);
    if (d.questionId) {
      const [existing] = await tx
        .select({ id: userInterviewAnswers.id })
        .from(userInterviewAnswers)
        .where(
          and(
            eq(userInterviewAnswers.questionId, d.questionId),
            answerApplicationFilter(d.applicationId),
          ),
        )
        .limit(1);
      if (existing) {
        await tx
          .update(userInterviewAnswers)
          .set(fields)
          .where(eq(userInterviewAnswers.id, existing.id));
        return { id: existing.id };
      }
    }
    const [row] = await tx
      .insert(userInterviewAnswers)
      .values({
        ...fields,
        userId: u.id,
        questionId: d.questionId,
        customQuestion: d.questionId ? null : d.customQuestion,
      })
      .returning({ id: userInterviewAnswers.id });
    return { id: row!.id };
  });
  if ("error" in res) return fail(res.error!, "not_found");
  revalidatePath("/interviews");
  return ok({ id: res.id });
}

/**
 * Record one practice session: practice_count + 1 and last_practiced_at = now. An answer that
 * was not started or still drafting moves to "practiced".
 */
export async function markInterviewPracticed(answerId: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(answerId).success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(u.id, (tx) =>
    tx
      .update(userInterviewAnswers)
      .set({
        practiceCount: sql`least(${userInterviewAnswers.practiceCount} + 1, 10000)`,
        lastPracticedAt: new Date(),
        status: sql`case when ${userInterviewAnswers.status} in ('not_started','drafting') then 'practiced' else ${userInterviewAnswers.status} end`,
        updatedAt: new Date(),
      })
      .where(eq(userInterviewAnswers.id, answerId))
      .returning({ id: userInterviewAnswers.id }),
  );
  if (!rows.length) return fail("Answer not found.", "not_found");
  revalidatePath("/interviews");
  return ok();
}

/** Mark a bank question practiced, creating the general answer row if needed. */
export async function markQuestionPracticed(questionId: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(questionId).success) return fail("Invalid request.", "invalid");
  if (!(await questionExists(questionId))) return fail("That question was not found.", "not_found");
  const id = await withUserScope(u.id, async (tx) => {
    const [existing] = await tx
      .select({ id: userInterviewAnswers.id })
      .from(userInterviewAnswers)
      .where(
        and(
          eq(userInterviewAnswers.questionId, questionId),
          isNull(userInterviewAnswers.applicationId),
        ),
      )
      .limit(1);
    if (existing) return existing.id;
    const [row] = await tx
      .insert(userInterviewAnswers)
      .values({ userId: u.id, questionId, status: "not_started" })
      .returning({ id: userInterviewAnswers.id });
    return row!.id;
  });
  return markInterviewPracticed(id);
}

export async function deleteInterviewAnswer(answerId: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(answerId).success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(u.id, (tx) =>
    tx
      .delete(userInterviewAnswers)
      .where(eq(userInterviewAnswers.id, answerId))
      .returning({ id: userInterviewAnswers.id }),
  );
  if (!rows.length) return fail("Answer not found.", "not_found");
  revalidatePath("/interviews");
  return ok();
}
