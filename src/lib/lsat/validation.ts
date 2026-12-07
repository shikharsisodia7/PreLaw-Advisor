/**
 * Rules for LSAT attempts and section results. They follow LSAC's published format history
 * (research.md §1a–1c): Analytical Reasoning was last given in June 2024, and from the
 * August 2024 test (the first test of the 2024–2025 testing year, which begins July 1) the
 * multiple-choice part has four sections, none of them Analytical Reasoning.
 */
import type { AttemptKind, AttemptStatus, TestFormat } from "@/db/schema/workspace";
import type { LsatSectionType } from "@/db/schema/lsat";

/** First day of the 2024–2025 testing year; the August 2024 test was its first test. */
export const CURRENT_FORMAT_START = "2024-07-01";

/** Maximum sections recorded for an attempt in each format. */
export const MAX_SECTIONS: Record<TestFormat, number> = {
  current: 4,
  pre_2024_with_ar: 6,
  unknown: 6,
};

export function sectionTypeAllowed(format: TestFormat, type: LsatSectionType): boolean {
  return type !== "analytical_reasoning" || format === "pre_2024_with_ar";
}

export function allowedSectionTypes(format: TestFormat): LsatSectionType[] {
  return (
    [
      "logical_reasoning",
      "reading_comprehension",
      "analytical_reasoning",
      "unscored_variable",
    ] as const
  ).filter((t) => sectionTypeAllowed(format, t));
}

/**
 * An official attempt's format must match its date. Practice tests may use either format at
 * any date (older practice tests remain available), so they are not checked.
 */
export function officialFormatConflict(
  kind: AttemptKind,
  format: TestFormat,
  testDate: string | null,
): string | null {
  if (kind !== "official" || !testDate || format === "unknown") return null;
  if (format === "pre_2024_with_ar" && testDate >= CURRENT_FORMAT_START)
    return "Official LSATs from August 2024 onward have no Analytical Reasoning section. Choose the current format for this date.";
  if (format === "current" && testDate < CURRENT_FORMAT_START)
    return "Official LSATs given before August 2024 included Analytical Reasoning. Choose the earlier format for this date.";
  return null;
}

export type AttemptRuleInput = {
  kind: AttemptKind;
  format: TestFormat;
  status: AttemptStatus;
  testDate: string | null;
  score: number | null;
};

/** Attempt-level rules. Returns a user-facing message or null. */
export function attemptRuleError(a: AttemptRuleInput, today: string): string | null {
  if (a.score !== null && a.status !== "completed")
    return "Only a completed attempt has a score. Clear the score or change the status.";
  if (a.score === null && a.status === "completed" && a.kind !== "official")
    return "Enter the scaled score for a completed practice, diagnostic or simulated test.";
  if (a.testDate && a.testDate > today && a.status !== "scheduled")
    return "A test dated in the future can only be marked as scheduled.";
  return officialFormatConflict(a.kind, a.format, a.testDate);
}

export type SectionRuleInput = {
  position: number;
  sectionType: LsatSectionType;
  questionCount: number | null;
  correctCount: number | null;
  unansweredCount: number | null;
};

export type ExistingSection = { id: string; position: number; sectionType: LsatSectionType };

/**
 * Validate one section against its attempt's format and the attempt's other sections.
 * `selfId` is the section being edited (excluded from the duplicate checks).
 */
export function sectionRuleError(
  format: TestFormat,
  s: SectionRuleInput,
  existing: readonly ExistingSection[],
  selfId?: string,
): string | null {
  if (!sectionTypeAllowed(format, s.sectionType))
    return format === "current"
      ? "The current LSAT format has no Analytical Reasoning section."
      : "Set this attempt's format to the earlier format (through June 2024) to record an Analytical Reasoning section.";
  const max = MAX_SECTIONS[format];
  if (!Number.isInteger(s.position) || s.position < 1 || s.position > max)
    return `Section position must be between 1 and ${max} for this format.`;
  const others = existing.filter((e) => e.id !== selfId);
  if (others.some((e) => e.position === s.position))
    return `There is already a section in position ${s.position}.`;
  if (others.length + 1 > max) return `This format has at most ${max} sections.`;
  if (
    s.sectionType === "unscored_variable" &&
    others.some((e) => e.sectionType === "unscored_variable")
  )
    return "This attempt already has an unscored section.";
  const { questionCount: q, correctCount: c, unansweredCount: u } = s;
  if (q !== null && c !== null && c > q)
    return "Correct answers cannot exceed the number of questions.";
  if (q !== null && u !== null && u > q)
    return "Unanswered questions cannot exceed the number of questions.";
  if (q !== null && c !== null && u !== null && c + u > q)
    return "Correct plus unanswered cannot exceed the number of questions.";
  return null;
}

/** Changing an attempt's format must not strand sections the new format does not allow. */
export function formatChangeError(
  format: TestFormat,
  existing: readonly ExistingSection[],
): string | null {
  if (existing.some((e) => !sectionTypeAllowed(format, e.sectionType)))
    return "This attempt has an Analytical Reasoning section. Remove it before choosing that format.";
  if (
    existing.length > MAX_SECTIONS[format] ||
    existing.some((e) => e.position > MAX_SECTIONS[format])
  )
    return `That format has at most ${MAX_SECTIONS[format]} sections. Remove or renumber sections first.`;
  return null;
}

/**
 * Students are asked never to paste LSAT question text. Pasted questions nearly always carry
 * the lettered answer choices, so text containing three or more "(A)"-style markers is refused.
 */
export function looksLikePastedQuestion(text: string | null | undefined): boolean {
  if (!text) return false;
  const markers = new Set(text.match(/\(([A-E])\)/g) ?? []);
  return markers.size >= 3;
}
