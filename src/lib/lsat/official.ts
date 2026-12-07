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
  const last = sorted[sorted.length - 1]!;
  return { score: last.lsatScore, testDate: last.testDate ?? null };
}
