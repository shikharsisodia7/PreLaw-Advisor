/**
 * Which attempts count as the student's LSAT for school comparisons and the advisor's
 * "your data": official, completed LSAT attempts with a score. Practice, diagnostic and
 * simulated scores never count, nor do scheduled, cancelled, absent or incomplete attempts.
 */

export type ScoreRowLike = {
  test: string;
  lsatScore: number | null;
  isPlanned: boolean;
  attemptKind?: string | null;
  attemptStatus?: string | null;
  testDate?: string | null;
  createdAt?: Date | string | null;
};

export function isOfficialCompletedLsat(
  r: ScoreRowLike,
): r is ScoreRowLike & { lsatScore: number } {
  return (
    r.test === "lsat" &&
    (r.attemptKind ?? "official") === "official" &&
    (r.attemptStatus ?? "completed") === "completed" &&
    !r.isPlanned &&
    r.lsatScore !== null
  );
}

export function officialLsatScores(rows: readonly ScoreRowLike[]): number[] {
  return rows.filter(isOfficialCompletedLsat).map((r) => r.lsatScore);
}

export function highestOfficialLsat(rows: readonly ScoreRowLike[]): number | null {
  const s = officialLsatScores(rows);
  return s.length ? Math.max(...s) : null;
}

/** The most recent official score by test date (undated rows only when none are dated). */
export function latestOfficialLsat(
  rows: readonly ScoreRowLike[],
): { score: number; testDate: string | null } | null {
  const official = rows.filter(isOfficialCompletedLsat);
  if (!official.length) return null;
  const t = (r: ScoreRowLike) => (r.createdAt ? new Date(r.createdAt).getTime() : 0);
  const sorted = [...official].sort((a, b) => {
    if (a.testDate && b.testDate && a.testDate !== b.testDate)
      return a.testDate < b.testDate ? -1 : 1;
    if (a.testDate && !b.testDate) return 1;
    if (!a.testDate && b.testDate) return -1;
    return t(a) - t(b);
  });
  const last = sorted.at(-1)!;
  return { score: last.lsatScore, testDate: last.testDate ?? null };
}

/**
 * The next scheduled official LSAT on or after `today` (date-only strings). Scheduled practice,
 * diagnostic and simulated tests are study plans, not test registrations, so they never count.
 */
export function nextScheduledOfficialLsat(
  rows: readonly ScoreRowLike[],
  today: string,
): string | null {
  const dates = rows
    .filter(
      (r) =>
        r.test === "lsat" &&
        (r.attemptKind ?? "official") === "official" &&
        (r.isPlanned || r.attemptStatus === "scheduled") &&
        !!r.testDate &&
        r.testDate >= today,
    )
    .map((r) => r.testDate!)
    .sort((a, b) => a.localeCompare(b));
  return dates[0] ?? null;
}

/**
 * Tests a law school accepts for admission, as stored in `applicant_test_scores.test`. The MPRE
 * shares that table but is a professional-responsibility exam for bar admission, so it is never
 * listed, counted or labelled as an admissions test (and never as a GRE). The GRE and JD-Next
 * are admissions tests with their own scales: each is listed as its own kind and never mixed
 * into LSAT figures.
 */
export const ADMISSIONS_TESTS = ["lsat", "gre", "jd_next"] as const;
export type AdmissionsTest = (typeof ADMISSIONS_TESTS)[number];

export function isAdmissionsTest(test: string): test is AdmissionsTest {
  return (ADMISSIONS_TESTS as readonly string[]).includes(test);
}

/** Display name for any stored test code. Unknown codes are shown as stored, never guessed. */
export function testLabel(test: string): string {
  if (test === "lsat") return "LSAT";
  if (test === "gre") return "GRE";
  if (test === "mpre") return "MPRE";
  if (test === "jd_next") return "JD-Next";
  if (test === "other") return "Other test";
  return test;
}
