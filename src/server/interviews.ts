import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { interviewQuestions, userInterviewAnswers } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";

export type Question = typeof interviewQuestions.$inferSelect;
export type Answer = typeof userInterviewAnswers.$inferSelect;

/** Active bank questions (public table), in bank order. */
export async function listQuestions(): Promise<Question[]> {
  return await getDb()
    .select()
    .from(interviewQuestions)
    .where(eq(interviewQuestions.status, "active"))
    .orderBy(asc(interviewQuestions.sortOrder));
}

export async function getQuestionBySlug(slug: string): Promise<Question | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [q] = await getDb()
    .select()
    .from(interviewQuestions)
    .where(eq(interviewQuestions.slug, slug))
    .limit(1);
  return q ?? null;
}

/** All of the student's answers (RLS-scoped), newest first. */
export async function listAnswers(userId: string): Promise<Answer[]> {
  return withUserScope(userId, (tx) =>
    tx.select().from(userInterviewAnswers).orderBy(desc(userInterviewAnswers.updatedAt)),
  );
}

export async function getAnswer(userId: string, id: string): Promise<Answer | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [a] = await withUserScope(userId, (tx) =>
    tx.select().from(userInterviewAnswers).where(eq(userInterviewAnswers.id, id)).limit(1),
  );
  return a ?? null;
}
