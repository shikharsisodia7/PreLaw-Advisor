import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import {
  applicantTestScores,
  lsatJournalEntries,
  lsatSectionResults,
  lsatStudyPlans,
  lsatStudySessions,
  lsatTargets,
  savedSchools,
} from "@/db/schema";
import { withUserScope, type UserTx } from "@/lib/db/user-scope";
import { sortAttempts, type StatAttempt } from "@/lib/lsat/stats";
import { num, type Percentiles } from "@/lib/lsat/schools";

/*
 * LSAT Center loaders. Every read goes through withUserScope, so row-level security limits it
 * to the signed-in student's own rows.
 */

export type AttemptRow = typeof applicantTestScores.$inferSelect;
export type SectionRow = typeof lsatSectionResults.$inferSelect;
export type SessionRow = typeof lsatStudySessions.$inferSelect;
export type PlanRow = typeof lsatStudyPlans.$inferSelect;
export type JournalRow = typeof lsatJournalEntries.$inferSelect;
export type TargetRow = typeof lsatTargets.$inferSelect;

export function toStat(a: AttemptRow): StatAttempt {
  return {
    id: a.id,
    testDate: a.testDate,
    kind: a.attemptKind,
    status: a.attemptStatus,
    format: a.testFormat,
    score: a.lsatScore,
    timed: a.timed,
    isPlanned: a.isPlanned,
    testName: a.testName,
    createdAt: a.createdAt,
  };
}

async function attemptsTx(tx: UserTx) {
  const rows = await tx
    .select()
    .from(applicantTestScores)
    .where(eq(applicantTestScores.test, "lsat"))
    .orderBy(asc(applicantTestScores.testDate), asc(applicantTestScores.createdAt));
  return sortAttempts(rows.map((r) => ({ ...toStat(r), row: r }))).map((r) => r.row);
}

/** The student's LSAT attempts, oldest first (undated last). */
export function loadAttempts(userId: string) {
  return withUserScope(userId, attemptsTx);
}

export function loadAttemptsAndSections(userId: string) {
  return withUserScope(userId, async (tx) => ({
    attempts: await attemptsTx(tx),
    sections: await tx
      .select()
      .from(lsatSectionResults)
      .orderBy(asc(lsatSectionResults.testScoreId), asc(lsatSectionResults.position)),
  }));
}

/** One attempt with its sections, or null when it is not the student's (RLS hides it). */
export function loadAttempt(userId: string, id: string) {
  return withUserScope(userId, async (tx) => {
    const a = (
      await tx
        .select()
        .from(applicantTestScores)
        .where(and(eq(applicantTestScores.id, id), eq(applicantTestScores.test, "lsat")))
        .limit(1)
    )[0];
    if (!a) return null;
    const sections = await tx
      .select()
      .from(lsatSectionResults)
      .where(eq(lsatSectionResults.testScoreId, id))
      .orderBy(asc(lsatSectionResults.position));
    const journalCount = (
      await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(lsatJournalEntries)
        .where(eq(lsatJournalEntries.testScoreId, id))
    )[0]?.n;
    return { attempt: a, sections, journalCount: journalCount ?? 0 };
  });
}

export function loadTarget(userId: string) {
  return withUserScope(
    userId,
    async (tx) => (await tx.select().from(lsatTargets).limit(1))[0] ?? null,
  );
}

export function loadStudy(userId: string, range?: { from: string; to: string }) {
  return withUserScope(userId, async (tx) => ({
    plans: await tx
      .select()
      .from(lsatStudyPlans)
      .orderBy(asc(lsatStudyPlans.status), desc(lsatStudyPlans.startsOn)),
    sessions: await tx
      .select()
      .from(lsatStudySessions)
      .where(
        range
          ? and(
              gte(lsatStudySessions.scheduledOn, range.from),
              lte(lsatStudySessions.scheduledOn, range.to),
            )
          : undefined,
      )
      .orderBy(asc(lsatStudySessions.scheduledOn), asc(lsatStudySessions.createdAt)),
  }));
}

/** Every session (for consistency statistics and weekly minutes). */
export function loadAllSessions(userId: string) {
  return withUserScope(userId, (tx) =>
    tx.select().from(lsatStudySessions).orderBy(asc(lsatStudySessions.scheduledOn)),
  );
}

export type JournalFilters = {
  section?: string | null;
  category?: string | null;
  mistake?: string | null;
  reviewed?: "yes" | "no" | null;
  from?: string | null;
  to?: string | null;
  q?: string | null;
  due?: boolean;
};

/** Escape LIKE wildcards so a search for "50%" matches literally. */
export function likePattern(q: string): string {
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  return `%${escaped}%`;
}

export function loadJournal(userId: string, f: JournalFilters = {}, today?: string) {
  return withUserScope(userId, async (tx) => {
    const conds: SQL[] = [];
    if (f.section) conds.push(eq(lsatJournalEntries.sectionType, f.section as never));
    if (f.category) conds.push(eq(lsatJournalEntries.questionCategory, f.category));
    if (f.mistake) conds.push(eq(lsatJournalEntries.mistakeType, f.mistake));
    if (f.reviewed === "yes") conds.push(eq(lsatJournalEntries.reviewed, true));
    if (f.reviewed === "no") conds.push(eq(lsatJournalEntries.reviewed, false));
    if (f.from) conds.push(gte(lsatJournalEntries.entryDate, f.from));
    if (f.to) conds.push(lte(lsatJournalEntries.entryDate, f.to));
    if (f.due && today) conds.push(lte(lsatJournalEntries.reviewOn, today));
    if (f.q) {
      const p = likePattern(f.q);
      conds.push(
        or(
          ilike(lsatJournalEntries.testName, p),
          ilike(lsatJournalEntries.whyChosen, p),
          ilike(lsatJournalEntries.correctReasoning, p),
          ilike(lsatJournalEntries.lesson, p),
        )!,
      );
    }
    const [entries, all] = await Promise.all([
      tx
        .select()
        .from(lsatJournalEntries)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(lsatJournalEntries.entryDate), desc(lsatJournalEntries.createdAt))
        .limit(500),
      tx
        .select({
          sectionType: lsatJournalEntries.sectionType,
          questionCategory: lsatJournalEntries.questionCategory,
          mistakeType: lsatJournalEntries.mistakeType,
          reviewed: lsatJournalEntries.reviewed,
          reviewOn: lsatJournalEntries.reviewOn,
        })
        .from(lsatJournalEntries),
    ]);
    return { entries, all };
  });
}

export type SchoolComparisonRow = {
  savedId: string;
  slug: string;
  name: string;
  status: string;
  statsYear: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
};

/** The student's saved schools with each school's latest verified published LSAT percentiles. */
export function loadSavedSchoolPercentiles(userId: string): Promise<SchoolComparisonRow[]> {
  return withUserScope(userId, async (tx) => {
    const res = await tx.execute<{
      saved_id: string;
      slug: string;
      name: string;
      status: string;
      stats_year: number | null;
      lsat_25: number | null;
      lsat_50: number | null;
      lsat_75: number | null;
    }>(sql`
      select s.id as saved_id, d.slug, d.name, s.status::text as status, d.stats_year,
             d.lsat_25, d.lsat_50, d.lsat_75
      from ${savedSchools} s
      join school_directory d on d.id = s.law_school_id
      order by d.name`);
    return res.rows.map((r) => ({
      savedId: r.saved_id,
      slug: r.slug,
      name: r.name,
      status: r.status,
      statsYear: num(r.stats_year),
      p25: num(r.lsat_25),
      p50: num(r.lsat_50),
      p75: num(r.lsat_75),
    }));
  });
}

/** Overview data in one transaction. */
export function loadOverview(userId: string, today: string) {
  return withUserScope(userId, async (tx) => ({
    attempts: await attemptsTx(tx),
    sections: await tx
      .select()
      .from(lsatSectionResults)
      .orderBy(asc(lsatSectionResults.testScoreId), asc(lsatSectionResults.position)),
    sessions: await tx.select().from(lsatStudySessions).orderBy(asc(lsatStudySessions.scheduledOn)),
    plans: await tx
      .select()
      .from(lsatStudyPlans)
      .orderBy(asc(lsatStudyPlans.status), desc(lsatStudyPlans.startsOn)),
    target: (await tx.select().from(lsatTargets).limit(1))[0] ?? null,
    upcoming: await tx
      .select()
      .from(lsatStudySessions)
      .where(
        and(eq(lsatStudySessions.status, "planned"), gte(lsatStudySessions.scheduledOn, today)),
      )
      .orderBy(asc(lsatStudySessions.scheduledOn), asc(lsatStudySessions.createdAt))
      .limit(5),
    overdue: (
      await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(lsatStudySessions)
        .where(
          and(
            eq(lsatStudySessions.status, "planned"),
            sql`${lsatStudySessions.scheduledOn} < ${today}`,
          ),
        )
    )[0]!.n,
    journal: await tx
      .select({
        sectionType: lsatJournalEntries.sectionType,
        questionCategory: lsatJournalEntries.questionCategory,
        mistakeType: lsatJournalEntries.mistakeType,
        reviewed: lsatJournalEntries.reviewed,
        reviewOn: lsatJournalEntries.reviewOn,
      })
      .from(lsatJournalEntries),
  }));
}

/**
 * The student's official GRE and JD-Next rows, newest first. Each test is shown as its own kind;
 * neither is mixed into LSAT statistics or charts. The MPRE is not an admissions test and is
 * never included.
 */
export function loadOtherAdmissionsTests(userId: string) {
  return withUserScope(userId, (tx) =>
    tx
      .select()
      .from(applicantTestScores)
      .where(
        and(
          inArray(applicantTestScores.test, ["gre", "jd_next"]),
          eq(applicantTestScores.attemptKind, "official"),
        ),
      )
      .orderBy(
        sql`${applicantTestScores.testDate} desc nulls last`,
        desc(applicantTestScores.createdAt),
      ),
  );
}

export type GreSchoolRow = {
  savedId: string;
  slug: string;
  name: string;
  status: string;
  reportYear: number | null;
  greEnrollees: number | null;
  verbal: Percentiles;
  quant: Percentiles;
  writing: Percentiles;
};

/**
 * Each saved school's latest verified ABA 509 admissions row for the whole entering class, with
 * its published GRE percentiles. A school that reported no GRE figures has nulls, which pages
 * render as "Not reported".
 */
export function loadSavedSchoolGrePercentiles(userId: string): Promise<GreSchoolRow[]> {
  return withUserScope(userId, async (tx) => {
    const res = await tx.execute<{
      saved_id: string;
      slug: string;
      name: string;
      status: string;
      report_year: number | null;
      gre_enrollees: number | null;
      gre_verbal_25: number | null;
      gre_verbal_50: number | null;
      gre_verbal_75: number | null;
      gre_quant_25: number | null;
      gre_quant_50: number | null;
      gre_quant_75: number | null;
      gre_writing_25: string | null;
      gre_writing_50: string | null;
      gre_writing_75: string | null;
    }>(sql`
      select s.id as saved_id, l.slug, l.name, s.status::text as status, a.report_year,
             a.gre_enrollees, a.gre_verbal_25, a.gre_verbal_50, a.gre_verbal_75,
             a.gre_quant_25, a.gre_quant_50, a.gre_quant_75,
             a.gre_writing_25, a.gre_writing_50, a.gre_writing_75
      from ${savedSchools} s
      join law_schools l on l.id = s.law_school_id
      left join lateral (
        select * from admissions_statistics x
        where x.law_school_id = s.law_school_id and x.cohort = 'all'
          and x.verification_status = 'verified'
        order by x.report_year desc
        limit 1
      ) a on true
      order by l.name`);
    return res.rows.map((r) => ({
      savedId: r.saved_id,
      slug: r.slug,
      name: r.name,
      status: r.status,
      reportYear: num(r.report_year),
      greEnrollees: num(r.gre_enrollees),
      verbal: { p25: num(r.gre_verbal_25), p50: num(r.gre_verbal_50), p75: num(r.gre_verbal_75) },
      quant: { p25: num(r.gre_quant_25), p50: num(r.gre_quant_50), p75: num(r.gre_quant_75) },
      writing: {
        p25: num(r.gre_writing_25),
        p50: num(r.gre_writing_50),
        p75: num(r.gre_writing_75),
      },
    }));
  });
}
