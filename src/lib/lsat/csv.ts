/**
 * CSV export of a student's own LSAT history. Cells are escaped against spreadsheet formula
 * injection: a cell whose text starts with = + - @ (or a tab or carriage return) is prefixed
 * with an apostrophe so spreadsheet programs show it as text instead of evaluating it.
 */

const FORMULA_START = /^[=+\-@\t\r]/;

function cellText(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
}

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = cellText(v);
  if (FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function csvRow(cells: readonly unknown[]): string {
  return cells.map(csvCell).join(",");
}

export type CsvAttempt = {
  id: string;
  testDate: string | null;
  attemptKind: string;
  testFormat: string;
  attemptStatus: string;
  lsatScore: number | null;
  provider: string | null;
  testName: string | null;
  timed: boolean | null;
  writingCompleted: boolean | null;
  verificationSource: string | null;
  verifiedOn: string | null;
  notes: string | null;
};

export type CsvSection = {
  testScoreId: string;
  position: number;
  sectionType: string;
  questionCount: number | null;
  correctCount: number | null;
  unansweredCount: number | null;
  timeSpentSeconds: number | null;
  timeLimitSeconds: number | null;
  completed: boolean;
  difficulty: string | null;
  notes: string | null;
};

export const CSV_HEADER = [
  "attempt_id",
  "test_date",
  "attempt_kind",
  "test_format",
  "attempt_status",
  "scaled_score",
  "provider",
  "test_name",
  "timed",
  "writing_completed",
  "verification_source",
  "verified_on",
  "attempt_notes",
  "section_position",
  "section_type",
  "question_count",
  "correct_count",
  "unanswered_count",
  "time_spent_seconds",
  "time_limit_seconds",
  "section_completed",
  "difficulty",
  "section_notes",
] as const;

/**
 * One row per section, with the attempt's fields repeated; an attempt without sections gets
 * one row with the section columns empty. Rows are in the order given.
 */
export function buildLsatCsv(attempts: readonly CsvAttempt[], sections: readonly CsvSection[]) {
  const bySection = new Map<string, CsvSection[]>();
  for (const s of sections) {
    const l = bySection.get(s.testScoreId) ?? [];
    l.push(s);
    bySection.set(s.testScoreId, l);
  }
  const lines = [csvRow(CSV_HEADER)];
  for (const a of attempts) {
    const base = [
      a.id,
      a.testDate,
      a.attemptKind,
      a.testFormat,
      a.attemptStatus,
      a.lsatScore,
      a.provider,
      a.testName,
      a.timed,
      a.writingCompleted,
      a.verificationSource,
      a.verifiedOn,
      a.notes,
    ];
    const secs = (bySection.get(a.id) ?? []).sort((x, y) => x.position - y.position);
    if (!secs.length) lines.push(csvRow([...base, ...new Array(10).fill(null)]));
    for (const s of secs)
      lines.push(
        csvRow([
          ...base,
          s.position,
          s.sectionType,
          s.questionCount,
          s.correctCount,
          s.unansweredCount,
          s.timeSpentSeconds,
          s.timeLimitSeconds,
          s.completed,
          s.difficulty,
          s.notes,
        ]),
      );
  }
  return lines.join("\r\n") + "\r\n";
}
