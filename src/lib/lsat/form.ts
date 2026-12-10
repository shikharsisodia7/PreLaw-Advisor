/** Small FormData readers used by the LSAT Center's server-rendered forms. */
import type { AttemptInput, JournalInput, SectionInput, SessionInput } from "@/server/actions/lsat";

const get = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

/** "yes" → true, "no" → false, anything else → null (not recorded). */
export function tri(fd: FormData, k: string): boolean | null {
  const v = get(fd, k);
  if (v === "yes") return true;
  return v === "no" ? false : null;
}

/** Keep only GET parameters that are a single string. */
export function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Build a query string from defined, non-empty values. */
export function qs(params: Record<string, string | number | null | undefined | false>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== null && v !== undefined && v !== false && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Seconds → "35:00" (or "1:05:00"). */
export function clock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  const hh = h ? `${h}:` : "";
  return `${hh}${mm}:${String(s).padStart(2, "0")}`;
}

/** Minutes → "1 h 30 min". */
export function minutesLabel(min: number | null | undefined): string {
  if (min === null || min === undefined) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Read the attempt form (shared by the add and edit forms). */
export function attemptFromForm(fd: FormData, id?: string): AttemptInput {
  return {
    id,
    attemptKind: get(fd, "attemptKind") as AttemptInput["attemptKind"],
    testFormat: get(fd, "testFormat") as AttemptInput["testFormat"],
    attemptStatus: get(fd, "attemptStatus") as AttemptInput["attemptStatus"],
    testDate: get(fd, "testDate"),
    lsatScore: get(fd, "lsatScore"),
    provider: get(fd, "provider"),
    testName: get(fd, "testName"),
    timed: tri(fd, "timed"),
    writingCompleted: tri(fd, "writingCompleted"),
    notes: get(fd, "notes"),
    verificationSource: get(fd, "verificationSource"),
    verifiedOn: get(fd, "verifiedOn"),
  };
}

export function sectionFromForm(fd: FormData, testScoreId: string, id?: string): SectionInput {
  const difficulty = get(fd, "difficulty");
  return {
    id,
    testScoreId,
    position: get(fd, "position"),
    sectionType: get(fd, "sectionType") as SectionInput["sectionType"],
    questionCount: get(fd, "questionCount"),
    correctCount: get(fd, "correctCount"),
    unansweredCount: get(fd, "unansweredCount"),
    timeSpentMinutes: get(fd, "timeSpentMinutes"),
    timeSpentSeconds: get(fd, "timeSpentSeconds"),
    timeLimitMinutes: get(fd, "timeLimitMinutes"),
    completed: get(fd, "completed") !== "no",
    difficulty: difficulty ? (difficulty as SectionInput["difficulty"]) : null,
    notes: get(fd, "notes"),
  };
}

export function sessionFromForm(fd: FormData, id?: string): SessionInput {
  const sectionType = get(fd, "sectionType");
  return {
    id,
    scheduledOn: get(fd, "scheduledOn"),
    activity: get(fd, "activity") as SessionInput["activity"],
    sectionType: sectionType ? (sectionType as SessionInput["sectionType"]) : null,
    plannedMinutes: get(fd, "plannedMinutes"),
    planId: get(fd, "planId") || null,
    testScoreId: get(fd, "testScoreId") || null,
    notes: get(fd, "notes"),
  };
}

export function journalFromForm(fd: FormData, id?: string): JournalInput {
  return {
    id,
    entryDate: get(fd, "entryDate"),
    testScoreId: get(fd, "testScoreId") || null,
    testName: get(fd, "testName"),
    sectionType: get(fd, "sectionType") as JournalInput["sectionType"],
    questionNumber: get(fd, "questionNumber"),
    questionCategory: get(fd, "questionCategory"),
    mistakeType: get(fd, "mistakeType"),
    whyChosen: get(fd, "whyChosen"),
    correctReasoning: get(fd, "correctReasoning"),
    lesson: get(fd, "lesson"),
    reviewOn: get(fd, "reviewOn"),
  };
}
