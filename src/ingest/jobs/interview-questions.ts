import { and, eq, notInArray } from "drizzle-orm";
import { interviewQuestions } from "@/db/schema";
import { INTERVIEW_BANK, validateInterviewBank } from "@/lib/interviews/bank";
import { recordError, valuesEqual, type RunContext } from "../store";

/**
 * Publish PreLaw Advisor's original interview-practice bank (`src/lib/interviews/bank.ts`).
 * Questions are matched by slug, so re-running changes nothing. A question that leaves the bank
 * is retired, never deleted, so students' saved answers keep pointing at it.
 */
export async function runInterviewQuestionsJob(ctx: RunContext): Promise<Record<string, unknown>> {
  const problems = validateInterviewBank();
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "interview_bank", message: p });
    return { published: false, problems };
  }
  ctx.counters.seen += INTERVIEW_BANK.length;
  if (ctx.dryRun) return { dryRun: true, questions: INTERVIEW_BANK.length };

  const existing = new Map(
    (await ctx.db.select().from(interviewQuestions)).map((r) => [r.slug, r]),
  );
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  for (const [i, q] of INTERVIEW_BANK.entries()) {
    const values = {
      slug: q.slug,
      category: q.category,
      prompt: q.prompt,
      guidance: q.guidance,
      sortOrder: (i + 1) * 10,
      status: "active" as const,
    };
    const prev = existing.get(q.slug);
    if (prev) {
      const same = (Object.keys(values) as (keyof typeof values)[]).every((k) =>
        valuesEqual(prev[k], values[k]),
      );
      if (same) {
        unchanged++;
        continue;
      }
    }
    const { slug: _slug, ...set } = values;
    await ctx.db
      .insert(interviewQuestions)
      .values(values)
      .onConflictDoUpdate({ target: interviewQuestions.slug, set });
    if (prev) updated++;
    else inserted++;
  }
  const retired = await ctx.db
    .update(interviewQuestions)
    .set({ status: "retired" })
    .where(
      and(
        eq(interviewQuestions.status, "active"),
        notInArray(
          interviewQuestions.slug,
          INTERVIEW_BANK.map((q) => q.slug),
        ),
      ),
    )
    .returning({ slug: interviewQuestions.slug });
  ctx.counters.inserted += inserted;
  ctx.counters.updated += updated + retired.length;
  ctx.counters.unchanged += unchanged;
  return {
    published: true,
    questions: INTERVIEW_BANK.length,
    inserted,
    updated,
    unchanged,
    retired: retired.map((r) => r.slug),
  };
}
