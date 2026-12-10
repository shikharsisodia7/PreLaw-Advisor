/**
 * Pure builders for the AI advisor's numbered context records. Each record carries a kind so
 * the student (and the model) can tell where a statement comes from:
 *   published  — official data with a source (ABA, the school's site, NCBE, BLS, a verified listing)
 *   your_data  — what the student entered themselves
 *   calculated — arithmetic PreLaw Advisor did on the two above (never a prediction)
 * The model's own answer is labeled "model-generated" in the UI.
 */
import { BAND_LABELS, positionAgainst, type Percentiles } from "@/lib/positioning";
import { ordinal } from "@/lib/compare";

export type RecordKind = "published" | "your_data" | "calculated";

export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
  published: "Published data",
  your_data: "Your data",
  calculated: "Calculated",
};

/** How each kind is described to the model inside the prompt. */
export const RECORD_KIND_PROMPT: Record<RecordKind, string> = {
  published: "published official data",
  your_data: "student-entered data",
  calculated: "calculated by PreLaw Advisor from the records above",
};

export type LsatRow = {
  score: number | null;
  testDate: string | null;
  isPlanned: boolean;
  attemptKind: string;
  attemptStatus: string;
};

/** Official completed attempts only (planned, cancelled, absent and practice tests excluded). */
export function officialScores(rows: LsatRow[]): number[] {
  return rows
    .filter(
      (r) =>
        r.attemptKind === "official" &&
        r.attemptStatus === "completed" &&
        !r.isPlanned &&
        typeof r.score === "number",
    )
    .map((r) => r.score!);
}

function practiceSummary(practice: LsatRow[]): string {
  if (!practice.length) return "no practice tests recorded";
  const recent = practice[0]!;
  const on = recent.testDate ? ` on ${recent.testDate}` : "";
  return `${practice.length} practice/diagnostic tests (not official scores); most recent ${recent.score}${on}`;
}

/** One line describing official and practice LSAT history separately. */
export function lsatHistoryText(rows: LsatRow[], today: string): string {
  const official = officialScores(rows);
  const practice = rows
    .filter((r) => r.attemptKind !== "official" && typeof r.score === "number")
    .sort((a, b) => (b.testDate ?? "").localeCompare(a.testDate ?? ""));
  const planned = rows
    .filter((r) => r.isPlanned && r.testDate && r.testDate >= today)
    .map((r) => r.testDate!)
    .sort(ordinal);
  const parts = [
    official.length
      ? `official LSAT scores (completed attempts): ${official.join(", ")}; highest ${Math.max(...official)}`
      : "no completed official LSAT recorded",
    practiceSummary(practice),
    planned.length ? `next planned official test ${planned[0]}` : null,
  ];
  return parts.filter(Boolean).join("; ");
}

/** Descriptive placement of the highest official LSAT against one school's published percentiles. */
export function positioningText(
  schoolName: string,
  highest: number | null,
  p: Percentiles,
  year: number | null,
): string | null {
  if (highest === null) return null;
  const band = positionAgainst(highest, p);
  if (band === "insufficient_data")
    return `${schoolName}: the school's published LSAT percentiles are incomplete, so no comparison is made.`;
  const classNote = year ? `, entering class fall ${year}` : "";
  return `${schoolName}: your highest official LSAT (${highest}) is ${BAND_LABELS[band].toLowerCase()} (${p.p25}/${p.p50}/${p.p75}${classNote}). This describes a past class and is not a chance of admission.`;
}

export type SavedOpportunityRow = {
  title: string;
  organization: string;
  status: string;
  deadline: string | null;
  deadlineKind: string;
  lastVerifiedAt: string | null;
  /** Set when the listing is closed or its fixed deadline has passed (date-only). */
  closure?: { kind: "closed" | "expired"; date: string | null } | null;
};

function deadlineWhen(o: SavedOpportunityRow): string {
  if (o.deadline) return `deadline ${o.deadline}`;
  return o.deadlineKind === "rolling" ? "rolling deadline" : "no published deadline";
}

function closureNote(closure: SavedOpportunityRow["closure"]): string {
  if (!closure) return "";
  if (closure.kind === "expired") return "; CLOSED: the deadline has passed";
  const on = closure.date ? ` on ${closure.date}` : "";
  return `; CLOSED: recorded as no longer accepting applications${on}`;
}

export function opportunitiesText(rows: SavedOpportunityRow[]): string {
  if (!rows.length) return "no saved opportunities";
  return rows
    .map((o) => {
      const when = deadlineWhen(o);
      const verified = o.lastVerifiedAt
        ? `, listing last verified ${o.lastVerifiedAt.slice(0, 10)}`
        : "";
      const closed = closureNote(o.closure);
      return `${o.title} at ${o.organization} (${o.status.replaceAll("_", " ")}; ${when}${verified}${closed})`;
    })
    .join("; ");
}

export type DeadlineRow = { title: string; dueDate: string; schoolName: string | null };

/** Deadlines due from today through `days` days ahead, as date-only strings. */
export function upcomingDeadlinesText(
  rows: DeadlineRow[],
  today: string,
  untilDate: string,
): string {
  const due = rows
    .filter((d) => d.dueDate >= today && d.dueDate <= untilDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (!due.length) return `no deadlines between ${today} and ${untilDate}`;
  return due
    .map((d) => {
      const school = d.schoolName ? ` (${d.schoolName})` : "";
      return `${d.dueDate}: ${d.title}${school}`;
    })
    .join("; ");
}

/** Add `days` to a YYYY-MM-DD date without going through local time. */
export function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d!) + days * 86_400_000);
  return t.toISOString().slice(0, 10);
}
