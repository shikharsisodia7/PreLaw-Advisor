import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { authUser } from "./auth";
import { verificationStatus } from "./enums";
import { lawSchools } from "./schools";
import { applications } from "./workspace";

/* Financial scenarios, bar jurisdictions and interview preparation (drizzle/0017_planning.sql). */

const ts = (name: string) => timestamp(name, { withTimezone: true });
const money = (name: string) => integer(name).notNull().default(0);

/** Private. Every amount is the student's own assumption; nothing is a quote or a guarantee. */
export const financialScenarios = pgTable(
  "financial_scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "set null" }),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "set null",
    }),
    years: smallint("years").notNull().default(3),
    tuitionAnnual: money("tuition_annual"),
    feesAnnual: money("fees_annual"),
    housingAnnual: money("housing_annual"),
    foodPersonalAnnual: money("food_personal_annual"),
    transportationAnnual: money("transportation_annual"),
    booksAnnual: money("books_annual"),
    healthInsuranceAnnual: money("health_insurance_annual"),
    otherAnnual: money("other_annual"),
    annualIncreasePct: numeric("annual_increase_pct", { precision: 4, scale: 2, mode: "number" })
      .notNull()
      .default(0),
    scholarshipAnnual: money("scholarship_annual"),
    scholarshipConditional: boolean("scholarship_conditional").notNull().default(false),
    scholarshipConditions: text("scholarship_conditions"),
    grantsAnnual: money("grants_annual"),
    savingsTotal: money("savings_total"),
    familySupportAnnual: money("family_support_annual"),
    workIncomeAnnual: money("work_income_annual"),
    loanInterestRatePct: numeric("loan_interest_rate_pct", {
      precision: 5,
      scale: 3,
      mode: "number",
    }),
    loanOriginationFeePct: numeric("loan_origination_fee_pct", {
      precision: 5,
      scale: 3,
      mode: "number",
    }),
    repaymentYears: smallint("repayment_years").notNull().default(10),
    /** Where prefilled numbers came from, e.g. "ABA 509, 2025 report". */
    prefillSource: text("prefill_source"),
    notes: text("notes"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("financial_scenarios_user_idx").on(t.userId, t.updatedAt)],
);

export type Tri = "not_verified";
export const barJurisdictions = pgTable("bar_jurisdictions", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").$type<"state" | "district" | "territory">().notNull(),
  authorityName: text("authority_name"),
  authorityUrl: text("authority_url"),
  ubeStatus: text("ube_status").$type<"ube" | "not_ube" | Tri>().notNull().default("not_verified"),
  nextgenStatus: text("nextgen_status")
    .$type<"adopted" | "not_adopted" | Tri>()
    .notNull()
    .default("not_verified"),
  mpreRequired: text("mpre_required").$type<"yes" | "no" | Tri>().notNull().default("not_verified"),
  mpreMinimumScore: integer("mpre_minimum_score"),
  notes: text("notes"),
  sourceUrl: text("source_url"),
  sourceOrganization: text("source_organization"),
  retrievedOn: date("retrieved_on"),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
  verifiedAt: ts("verified_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/**
 * Published bar admission facts per jurisdiction (drizzle/0036_bar_requirements.sql). A changed
 * value supersedes the old row instead of overwriting it.
 */
export const barJurisdictionFacts = pgTable(
  "bar_jurisdiction_facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jurisdictionCode: text("jurisdiction_code")
      .notNull()
      .references(() => barJurisdictions.code),
    field: text("field").notNull(),
    value: jsonb("value").$type<Record<string, unknown>>().notNull(),
    summary: text("summary").notNull(),
    detail: text("detail"),
    /** "YYYY-MM" when the fact takes effect in a given month; null for current rules. */
    effectiveMonth: text("effective_month"),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title").notNull(),
    sourceOrganization: text("source_organization").notNull(),
    sourceModifiedOn: date("source_modified_on"),
    extraSources: jsonb("extra_sources")
      .$type<{ url: string; title: string }[]>()
      .notNull()
      .default([]),
    remarkFingerprint: text("remark_fingerprint"),
    retrievedOn: date("retrieved_on").notNull(),
    verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
    reviewNote: text("review_note"),
    verifiedAt: ts("verified_at"),
    supersededAt: ts("superseded_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bar_jurisdiction_facts_active")
      .on(t.jurisdictionCode, t.field)
      .where(sql`superseded_at IS NULL`),
  ],
);

export const INTERVIEW_CATEGORIES = [
  "why_law",
  "why_school",
  "personal_statement",
  "behavioral",
  "ethical",
  "situational",
  "career_goals",
  "questions_to_ask",
] as const;
export type InterviewCategory = (typeof INTERVIEW_CATEGORIES)[number];

export const interviewQuestions = pgTable("interview_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  category: text("category").$type<InterviewCategory>().notNull(),
  prompt: text("prompt").notNull(),
  guidance: text("guidance"),
  sortOrder: integer("sort_order").notNull().default(0),
  status: text("status").$type<"active" | "retired">().notNull().default("active"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const userInterviewAnswers = pgTable(
  "user_interview_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").references(() => interviewQuestions.id, {
      onDelete: "set null",
    }),
    customQuestion: text("custom_question"),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "set null",
    }),
    answer: text("answer"),
    notes: text("notes"),
    status: text("status")
      .$type<"not_started" | "drafting" | "practiced" | "confident">()
      .notNull()
      .default("not_started"),
    practiceCount: integer("practice_count").notNull().default(0),
    lastPracticedAt: ts("last_practiced_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("user_interview_answers_user_idx").on(t.userId, t.updatedAt)],
);
