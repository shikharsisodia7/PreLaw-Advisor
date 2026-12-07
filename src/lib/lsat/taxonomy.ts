/**
 * Labels and vocabularies for the LSAT Center. The question categories and mistake types are
 * PreLaw Advisor's own descriptive wording. They are not taken from LSAC or from any commercial
 * prep course, and no LSAT question text is ever stored.
 */
import type { AttemptKind, AttemptStatus, TestFormat } from "@/db/schema/workspace";
import type { LsatSectionType, StudyActivity, StudySessionStatus } from "@/db/schema/lsat";

export const ATTEMPT_KINDS = ["official", "practice", "diagnostic", "simulated"] as const;
export const TEST_FORMATS = ["current", "pre_2024_with_ar", "unknown"] as const;
export const ATTEMPT_STATUSES = [
  "completed",
  "incomplete",
  "cancelled",
  "absent",
  "scheduled",
] as const;
export const SECTION_TYPES = [
  "logical_reasoning",
  "reading_comprehension",
  "analytical_reasoning",
  "unscored_variable",
] as const satisfies readonly LsatSectionType[];
export const DIFFICULTIES = ["easier", "typical", "harder"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const ATTEMPT_KIND_LABELS: Record<AttemptKind, string> = {
  official: "Official",
  practice: "Practice",
  diagnostic: "Diagnostic",
  simulated: "Simulated",
};

export const ATTEMPT_KIND_HELP: Record<AttemptKind, string> = {
  official:
    "An LSAT administered by LSAC. Enter the score exactly as it appears on your LSAC score report.",
  practice: "A practice test you took and scored yourself.",
  diagnostic: "A baseline test taken before or early in your preparation.",
  simulated: "A practice test taken under test-day conditions: timing, breaks and setting.",
};

export const TEST_FORMAT_LABELS: Record<TestFormat, string> = {
  current: "Current format (August 2024 onward, no Analytical Reasoning)",
  pre_2024_with_ar: "Earlier format with Analytical Reasoning (through June 2024)",
  unknown: "Not sure",
};

export const TEST_FORMAT_SHORT: Record<TestFormat, string> = {
  current: "Current",
  pre_2024_with_ar: "With AR (pre-Aug 2024)",
  unknown: "Format not recorded",
};

export const ATTEMPT_STATUS_LABELS: Record<AttemptStatus, string> = {
  completed: "Completed",
  incomplete: "Incomplete",
  cancelled: "Score cancelled",
  absent: "Absent",
  scheduled: "Scheduled",
};

export const SECTION_LABELS: Record<LsatSectionType, string> = {
  logical_reasoning: "Logical Reasoning",
  reading_comprehension: "Reading Comprehension",
  analytical_reasoning: "Analytical Reasoning",
  unscored_variable: "Unscored section",
};

export const SECTION_SHORT: Record<LsatSectionType, string> = {
  logical_reasoning: "LR",
  reading_comprehension: "RC",
  analytical_reasoning: "AR",
  unscored_variable: "Unscored",
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easier: "Felt easier than usual",
  typical: "Felt typical",
  harder: "Felt harder than usual",
};

export const STUDY_ACTIVITY_LABELS: Record<StudyActivity, string> = {
  practice_test: "Full practice test",
  section_practice: "Timed section",
  drill: "Question drill",
  review: "Review of missed questions",
  reading: "Reading practice",
  writing: "Argumentative Writing practice",
  other: "Other",
};

export const SESSION_STATUS_LABELS: Record<StudySessionStatus, string> = {
  planned: "Planned",
  completed: "Completed",
  missed: "Missed",
  rescheduled: "Rescheduled",
  skipped: "Skipped",
};

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export const STUDY_PRIORITIES = [
  { key: "lr_accuracy", label: "Logical Reasoning accuracy" },
  { key: "rc_accuracy", label: "Reading Comprehension accuracy" },
  { key: "timing", label: "Pacing and timing" },
  { key: "endurance", label: "Stamina across a full test" },
  { key: "conditional_reasoning", label: "If-then reasoning" },
  { key: "review_habits", label: "Reviewing missed questions" },
  { key: "argumentative_writing", label: "Argumentative Writing" },
  { key: "test_day", label: "Test-day logistics" },
] as const;
export const PRIORITY_KEYS = new Set<string>(STUDY_PRIORITIES.map((p) => p.key));
export const priorityLabel = (k: string) => STUDY_PRIORITIES.find((p) => p.key === k)?.label ?? k;

/* ── Wrong-answer journal vocabulary ──────────────────────────────────────── */

export type Category = { key: string; label: string };

const LR_CATEGORIES: Category[] = [
  { key: "lr_main_point", label: "Main point of an argument" },
  { key: "lr_supported_claim", label: "Claim the facts support" },
  { key: "lr_required_premise", label: "Unstated premise the argument needs" },
  { key: "lr_completing_premise", label: "Premise that would complete the argument" },
  { key: "lr_reasoning_error", label: "Error in the reasoning" },
  { key: "lr_adds_support", label: "New information that adds support" },
  { key: "lr_reduces_support", label: "New information that reduces support" },
  { key: "lr_resolve_conflict", label: "Explaining an apparent conflict" },
  { key: "lr_method", label: "How the argument proceeds" },
  { key: "lr_statement_role", label: "Role a statement plays" },
  { key: "lr_similar_reasoning", label: "Matching a pattern of reasoning" },
  { key: "lr_similar_error", label: "Matching a reasoning error" },
  { key: "lr_principle", label: "Applying or identifying a principle" },
  { key: "lr_point_at_issue", label: "What two speakers disagree about" },
  { key: "lr_useful_question", label: "Question that would help evaluate" },
  { key: "lr_if_then", label: "If-then relationships" },
];

const RC_CATEGORIES: Category[] = [
  { key: "rc_main_idea", label: "Purpose or main idea of a passage" },
  { key: "rc_stated_detail", label: "Detail stated in the passage" },
  { key: "rc_inference", label: "Inference from the passage" },
  { key: "rc_author_view", label: "Author's attitude or viewpoint" },
  { key: "rc_structure", label: "Organization or function of a part" },
  { key: "rc_paired_passages", label: "Relationship between paired passages" },
  { key: "rc_new_case", label: "Applying passage ideas to a new case" },
  { key: "rc_word_in_context", label: "Meaning of a word or phrase in context" },
  { key: "rc_effect_of_info", label: "Effect of new information" },
];

const AR_CATEGORIES: Category[] = [
  { key: "ar_ordering", label: "Ordering setup" },
  { key: "ar_grouping", label: "Grouping or selection setup" },
  { key: "ar_combined", label: "Combined ordering and grouping" },
  { key: "ar_rule_use", label: "Applying the rules" },
  { key: "ar_new_condition", label: "Question adding a new condition" },
  { key: "ar_rule_substitute", label: "Substituting a rule" },
];

const OTHER: Category = { key: "other", label: "Other or not sure" };

export const QUESTION_CATEGORIES: Record<LsatSectionType, Category[]> = {
  logical_reasoning: [...LR_CATEGORIES, OTHER],
  reading_comprehension: [...RC_CATEGORIES, OTHER],
  analytical_reasoning: [...AR_CATEGORIES, OTHER],
  // The unscored section is one more Logical Reasoning or Reading Comprehension section.
  unscored_variable: [...LR_CATEGORIES, ...RC_CATEGORIES, OTHER],
};

const ALL_CATEGORIES = new Map<string, string>(
  [...LR_CATEGORIES, ...RC_CATEGORIES, ...AR_CATEGORIES, OTHER].map((c) => [c.key, c.label]),
);

export const categoryLabel = (k: string | null | undefined) =>
  k ? (ALL_CATEGORIES.get(k) ?? k) : "Not categorized";

export function categoryAllowed(section: LsatSectionType, key: string): boolean {
  return QUESTION_CATEGORIES[section].some((c) => c.key === key);
}

export const MISTAKE_TYPES: Category[] = [
  { key: "misread_question", label: "Misread what the question asked" },
  { key: "misread_text", label: "Misread the passage or argument" },
  { key: "missed_qualifier", label: "Overlooked a qualifier such as some, most or only" },
  { key: "reversed_if_then", label: "Reversed or negated an if-then statement" },
  { key: "appealing_unsupported", label: "Chose an appealing answer the text does not support" },
  { key: "outside_scope", label: "Chose an answer outside the scope" },
  { key: "too_strong", label: "Chose an answer that claims too much" },
  { key: "changed_correct", label: "Changed away from the right answer" },
  { key: "eliminated_correct", label: "Eliminated the right answer too early" },
  { key: "no_prediction", label: "Did not predict an answer before reading the choices" },
  { key: "rushed", label: "Rushed because of time" },
  { key: "over_invested", label: "Spent too long and lost time later" },
  { key: "blind_guess", label: "Guessed without working the question" },
  { key: "concept_gap", label: "A concept I had not learned yet" },
  { key: "careless_slip", label: "Careless slip" },
  OTHER,
];
const MISTAKES = new Map(MISTAKE_TYPES.map((m) => [m.key, m.label]));
export const MISTAKE_KEYS = new Set(MISTAKES.keys());
export const mistakeLabel = (k: string | null | undefined) =>
  k ? (MISTAKES.get(k) ?? k) : "Not recorded";

/** Colors and markers for chart series. Meaning is always repeated in a legend and a table. */
export const KIND_STYLE: Record<
  AttemptKind,
  { color: string; marker: "circle" | "square" | "triangle" | "diamond"; dashed: boolean }
> = {
  official: { color: "var(--primary)", marker: "circle", dashed: false },
  practice: { color: "var(--slate)", marker: "square", dashed: true },
  diagnostic: { color: "var(--warning)", marker: "triangle", dashed: true },
  simulated: { color: "var(--success)", marker: "diamond", dashed: true },
};

export const SECTION_STYLE: Record<
  LsatSectionType,
  { color: string; marker: "circle" | "square" | "triangle" | "diamond"; dashed: boolean }
> = {
  logical_reasoning: { color: "var(--primary)", marker: "circle", dashed: false },
  reading_comprehension: { color: "var(--slate)", marker: "square", dashed: true },
  analytical_reasoning: { color: "var(--warning)", marker: "triangle", dashed: true },
  unscored_variable: { color: "var(--success)", marker: "diamond", dashed: true },
};
