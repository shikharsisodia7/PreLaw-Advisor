import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { applicantTestScores } from "./workspace";

/*
 * LSAT Center. Private applicant data under RLS (drizzle/0013_lsat_center.sql). A test attempt
 * itself lives in `applicant_test_scores`; these tables hang off it or off the user.
 */

export const LSAT_SECTION_TYPES = [
  "logical_reasoning",
  "reading_comprehension",
  "analytical_reasoning",
  "unscored_variable",
] as const;
export type LsatSectionType = (typeof LSAT_SECTION_TYPES)[number];

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" });

const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const lsatSectionResults = pgTable(
  "lsat_section_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    testScoreId: uuid("test_score_id")
      .notNull()
      .references(() => applicantTestScores.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    sectionType: text("section_type").$type<LsatSectionType>().notNull(),
    questionCount: smallint("question_count"),
    correctCount: smallint("correct_count"),
    unansweredCount: smallint("unanswered_count"),
    timeSpentSeconds: integer("time_spent_seconds"),
    timeLimitSeconds: integer("time_limit_seconds"),
    completed: boolean("completed").notNull().default(true),
    difficulty: text("difficulty").$type<"easier" | "typical" | "harder">(),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("lsat_section_results_uq").on(t.testScoreId, t.position),
    index("lsat_section_results_user_idx").on(t.userId, t.sectionType),
    check(
      "lsat_section_type",
      sql`${t.sectionType} in ('logical_reasoning','reading_comprehension','analytical_reasoning','unscored_variable')`,
    ),
  ],
);

export const lsatTargets = pgTable("lsat_targets", {
  userId: owner().primaryKey(),
  targetScore: integer("target_score"),
  targetTestDate: date("target_test_date"),
  baselineScore: integer("baseline_score"),
  weeklyHours: numeric("weekly_hours", { precision: 4, scale: 1, mode: "number" }),
  preferredDays: text("preferred_days")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  priorities: text("priorities")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  notes: text("notes"),
  ...timestamps(),
});

export const lsatStudyPlans = pgTable(
  "lsat_study_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    name: text("name").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    weeklyMinutesGoal: integer("weekly_minutes_goal"),
    status: text("status").$type<"active" | "archived">().notNull().default("active"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [index("lsat_study_plans_user_idx").on(t.userId, t.status)],
);

export const STUDY_ACTIVITIES = [
  "practice_test",
  "section_practice",
  "drill",
  "review",
  "reading",
  "writing",
  "other",
] as const;
export type StudyActivity = (typeof STUDY_ACTIVITIES)[number];
export const STUDY_SESSION_STATUSES = [
  "planned",
  "completed",
  "missed",
  "rescheduled",
  "skipped",
] as const;
export type StudySessionStatus = (typeof STUDY_SESSION_STATUSES)[number];

export const lsatStudySessions = pgTable(
  "lsat_study_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    planId: uuid("plan_id").references(() => lsatStudyPlans.id, { onDelete: "set null" }),
    scheduledOn: date("scheduled_on").notNull(),
    activity: text("activity").$type<StudyActivity>().notNull(),
    sectionType: text("section_type").$type<LsatSectionType>(),
    plannedMinutes: integer("planned_minutes"),
    actualMinutes: integer("actual_minutes"),
    status: text("status").$type<StudySessionStatus>().notNull().default("planned"),
    rescheduledFromId: uuid("rescheduled_from_id").references(
      (): AnyPgColumn => lsatStudySessions.id,
      { onDelete: "set null" },
    ),
    testScoreId: uuid("test_score_id").references(() => applicantTestScores.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index("lsat_study_sessions_user_idx").on(t.userId, t.scheduledOn)],
);

export const lsatJournalEntries = pgTable(
  "lsat_journal_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    entryDate: date("entry_date").notNull(),
    testScoreId: uuid("test_score_id").references(() => applicantTestScores.id, {
      onDelete: "set null",
    }),
    testName: text("test_name"),
    sectionType: text("section_type").$type<LsatSectionType>().notNull(),
    questionNumber: smallint("question_number"),
    questionCategory: text("question_category"),
    mistakeType: text("mistake_type"),
    whyChosen: text("why_chosen"),
    correctReasoning: text("correct_reasoning"),
    lesson: text("lesson"),
    reviewed: boolean("reviewed").notNull().default(false),
    reviewOn: date("review_on"),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    index("lsat_journal_entries_user_idx").on(t.userId, t.entryDate),
    index("lsat_journal_entries_category_idx").on(
      t.userId,
      t.sectionType,
      t.questionCategory,
      t.mistakeType,
    ),
  ],
);
