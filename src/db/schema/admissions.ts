import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  time,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { deadlineKind, essayKind, programTrack, requirementLevel, testKind } from "./enums";
import { lawSchools, provenanceColumns } from "./schools";

/**
 * An application cycle, e.g. label "2026-2027" for students entering in fall 2027.
 * Requirements always hang off a cycle so a new cycle never overwrites an old one.
 */
export const admissionsCycles = pgTable("admissions_cycles", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull().unique(),
  entryYear: integer("entry_year").notNull().unique(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(),
});

/** Per-school, per-cycle admissions requirements (the scalar parts). */
export const admissionsRequirements = pgTable(
  "admissions_requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    track: programTrack("track").notNull().default("full_time"),
    applicationFee: numeric("application_fee", { precision: 8, scale: 2, mode: "number" }),
    feeWaiverInfo: text("fee_waiver_info"),
    casRequired: boolean("cas_required"),
    resumeRequired: boolean("resume_required"),
    characterFitnessQuestions: boolean("character_fitness_questions"),
    addendumGuidance: text("addendum_guidance"),
    interviewPolicy: text("interview_policy"),
    videoInterview: boolean("video_interview"),
    transcriptRequirements: text("transcript_requirements"),
    internationalRequirements: text("international_requirements"),
    englishProficiency: text("english_proficiency"),
    reapplicationPolicy: text("reapplication_policy"),
    transferInfo: text("transfer_info"),
    visitingInfo: text("visiting_info"),
    rollingAdmissions: boolean("rolling_admissions"),
    applicationUrl: text("application_url"),
    admissionsContactUrl: text("admissions_contact_url"),
    financialAidUrl: text("financial_aid_url"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("admissions_requirements_uq").on(t.lawSchoolId, t.cycleId, t.track),
    check(
      "admissions_fee_nonnegative",
      sql`(${t.applicationFee} is null or ${t.applicationFee} >= 0)`,
    ),
  ],
);

/**
 * Official deadlines. `deadlineTime` stays null when the source gives only a date — a time
 * is never invented. `timeZone` is set only when the source states one.
 */
export const applicationDeadlines = pgTable(
  "application_deadlines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    track: programTrack("track").notNull().default("full_time"),
    kind: deadlineKind("kind").notNull(),
    label: text("label").notNull(),
    deadlineDate: date("deadline_date").notNull(),
    deadlineTime: time("deadline_time"),
    timeZone: text("time_zone"),
    binding: boolean("binding"),
    notes: text("notes"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("application_deadlines_uq").on(t.lawSchoolId, t.cycleId, t.track, t.kind, t.label),
    index("application_deadlines_date_idx").on(t.deadlineDate),
  ],
);

export const essayPrompts = pgTable(
  "essay_prompts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    kind: essayKind("kind").notNull(),
    title: text("title").notNull(),
    requirement: requirementLevel("requirement").notNull(),
    promptText: text("prompt_text"),
    pageLimit: numeric("page_limit", { precision: 4, scale: 1, mode: "number" }),
    wordLimit: integer("word_limit"),
    characterLimit: integer("character_limit"),
    formattingNotes: text("formatting_notes"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("essay_prompts_uq").on(t.lawSchoolId, t.cycleId, t.kind, t.title)],
);

export const testPolicies = pgTable(
  "test_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    test: testKind("test").notNull(),
    accepted: boolean("accepted").notNull(),
    timingNotes: text("timing_notes"),
    notes: text("notes"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("test_policies_uq").on(t.lawSchoolId, t.cycleId, t.test)],
);

export const recommendationRequirements = pgTable(
  "recommendation_requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    requiredCount: integer("required_count"),
    minimumCount: integer("minimum_count"),
    maximumCount: integer("maximum_count"),
    preferredRecommenders: text("preferred_recommenders"),
    notes: text("notes"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("recommendation_requirements_uq").on(t.lawSchoolId, t.cycleId),
    check(
      "recommendation_counts_ordered",
      sql`(${t.minimumCount} is null or ${t.maximumCount} is null or ${t.minimumCount} <= ${t.maximumCount})`,
    ),
  ],
);
