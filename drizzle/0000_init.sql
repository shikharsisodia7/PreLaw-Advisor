CREATE TYPE "public"."accreditation_status" AS ENUM('aba_approved', 'aba_provisional', 'aba_probation', 'aba_teach_out', 'state_accredited', 'unaccredited', 'closed');--> statement-breakpoint
CREATE TYPE "public"."app_role" AS ENUM('admin', 'data_reviewer');--> statement-breakpoint
CREATE TYPE "public"."application_status" AS ENUM('planning', 'in_progress', 'submitted', 'complete', 'under_review', 'interview', 'waitlisted', 'admitted', 'rejected', 'withdrawn', 'deposited', 'attending');--> statement-breakpoint
CREATE TYPE "public"."bar_report_kind" AS ENUM('first_time', 'ultimate');--> statement-breakpoint
CREATE TYPE "public"."change_status" AS ENUM('auto_approved', 'pending', 'approved', 'rejected', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."checklist_source" AS ENUM('requirement', 'custom');--> statement-breakpoint
CREATE TYPE "public"."checklist_status" AS ENUM('not_started', 'in_progress', 'ready', 'submitted', 'complete', 'not_applicable');--> statement-breakpoint
CREATE TYPE "public"."cohort" AS ENUM('all', 'full_time', 'part_time');--> statement-breakpoint
CREATE TYPE "public"."cost_component" AS ENUM('tuition', 'mandatory_fees', 'books_supplies', 'housing_food', 'living_on_campus', 'living_off_campus', 'living_at_home', 'transportation', 'personal', 'health_insurance', 'loan_fees', 'other', 'total_coa');--> statement-breakpoint
CREATE TYPE "public"."deadline_kind" AS ENUM('application_open', 'priority', 'regular', 'final', 'early_decision', 'early_decision_2', 'rolling', 'scholarship', 'financial_aid', 'seat_deposit', 'second_deposit', 'other');--> statement-breakpoint
CREATE TYPE "public"."decision_outcome" AS ENUM('admitted', 'rejected', 'waitlisted', 'deferred', 'held', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."directory_status" AS ENUM('active', 'inactive', 'needs_review');--> statement-breakpoint
CREATE TYPE "public"."document_kind" AS ENUM('resume', 'personal_statement', 'supplemental_essay', 'addendum', 'transcript_unofficial', 'scholarship_letter', 'decision_letter', 'other');--> statement-breakpoint
CREATE TYPE "public"."essay_kind" AS ENUM('personal_statement', 'diversity', 'why_school', 'addendum', 'optional', 'supplemental', 'character_fitness', 'other');--> statement-breakpoint
CREATE TYPE "public"."essay_status" AS ENUM('not_started', 'drafting', 'revising', 'final');--> statement-breakpoint
CREATE TYPE "public"."ft_pt_preference" AS ENUM('full_time', 'part_time', 'either');--> statement-breakpoint
CREATE TYPE "public"."ingestion_job" AS ENUM('schools', 'aba509', 'employment', 'bar', 'admissions', 'verify', 'coverage');--> statement-breakpoint
CREATE TYPE "public"."institution_type" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."program_kind" AS ENUM('jd_full_time', 'jd_part_time', 'jd_hybrid', 'joint_degree', 'certificate', 'concentration', 'clinic', 'externship', 'journal', 'moot_court', 'study_abroad', 'other');--> statement-breakpoint
CREATE TYPE "public"."program_track" AS ENUM('full_time', 'part_time', 'other');--> statement-breakpoint
CREATE TYPE "public"."recommendation_status" AS ENUM('planned', 'requested', 'confirmed', 'submitted', 'complete');--> statement-breakpoint
CREATE TYPE "public"."requirement_level" AS ENUM('required', 'optional', 'conditional');--> statement-breakpoint
CREATE TYPE "public"."residency" AS ENUM('resident', 'nonresident', 'any');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('running', 'succeeded', 'partial', 'failed');--> statement-breakpoint
CREATE TYPE "public"."saved_school_status" AS ENUM('researching', 'considering', 'applying', 'submitted', 'complete', 'interview', 'waitlisted', 'admitted', 'rejected', 'withdrawn', 'deposited', 'attending');--> statement-breakpoint
CREATE TYPE "public"."scholarship_type" AS ENUM('merit', 'need_based', 'named', 'conditional_merit', 'other');--> statement-breakpoint
CREATE TYPE "public"."test_kind" AS ENUM('lsat', 'gre', 'jd_next', 'other');--> statement-breakpoint
CREATE TYPE "public"."tuition_basis" AS ENUM('annual', 'per_credit');--> statement-breakpoint
CREATE TYPE "public"."user_deadline_source" AS ENUM('user', 'official');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('verified', 'unverified', 'pending_review', 'parse_failed', 'rejected', 'superseded');--> statement-breakpoint
CREATE TABLE "auth_account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "auth_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "auth_user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" text NOT NULL,
	"role" "app_role" NOT NULL,
	"granted_by" text,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "aba509_basics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"school_type" text,
	"application_deadline_text" text,
	"application_fee_text" text,
	"application_fee_amount" numeric(10, 2),
	"financial_aid_deadline_text" text,
	"term" text,
	"beginning_months" text,
	"conferral_months" text,
	"credit_hours_required" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accreditation_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"status" "accreditation_status" NOT NULL,
	"authority" text NOT NULL,
	"approval_year" integer,
	"observed_at" timestamp with time zone NOT NULL,
	"notes" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admissions_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"cohort" "cohort" NOT NULL,
	"applications" integer,
	"offers" integer,
	"acceptance_rate" numeric(6, 2),
	"enrollees_from_pool" integer,
	"other_first_year_enrollees" integer,
	"first_year_enrollment" integer,
	"gpa_25" numeric(4, 2),
	"gpa_50" numeric(4, 2),
	"gpa_75" numeric(4, 2),
	"gpa_excluded" integer,
	"lsat_enrollees" integer,
	"lsat_25" integer,
	"lsat_50" integer,
	"lsat_75" integer,
	"gre_enrollees" integer,
	"gre_verbal_25" integer,
	"gre_verbal_50" integer,
	"gre_verbal_75" integer,
	"gre_quant_25" integer,
	"gre_quant_50" integer,
	"gre_quant_75" integer,
	"gre_writing_25" numeric(3, 1),
	"gre_writing_50" numeric(3, 1),
	"gre_writing_75" numeric(3, 1),
	"jd_next_enrollees" integer,
	"jd_next_25" integer,
	"jd_next_50" integer,
	"jd_next_75" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_lsat_range" CHECK (("admissions_statistics"."lsat_50" is null or "admissions_statistics"."lsat_50" between 120 and 180)),
	CONSTRAINT "admissions_gpa_range" CHECK (("admissions_statistics"."gpa_50" is null or "admissions_statistics"."gpa_50" between 0 and 4.33))
);
--> statement-breakpoint
CREATE TABLE "attrition_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"jd_level" text NOT NULL,
	"academic" integer,
	"other" integer,
	"academic_pct" numeric(6, 2),
	"other_pct" numeric(6, 2),
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bar_passage_outcomes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"jurisdiction" text NOT NULL,
	"takers" integer,
	"passers" integer,
	"pass_pct" numeric(6, 2),
	"jurisdiction_pct" numeric(6, 2),
	"difference_pct" numeric(6, 2)
);
--> statement-breakpoint
CREATE TABLE "bar_passage_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"kind" "bar_report_kind" NOT NULL,
	"graduation_year" integer NOT NULL,
	"graduates" integer,
	"did_not_take" integer,
	"no_information" integer,
	"prior_year_first_time_takers" integer,
	"took_before_graduation" integer,
	"took_after_graduation" integer,
	"takers" integer,
	"passers" integer,
	"alternative_pathways" integer,
	"pass_pct" numeric(6, 2),
	"weighted_jurisdiction_pct" numeric(6, 2),
	"difference_pct" numeric(6, 2),
	"pass_pct_incl_alt_pathways" numeric(6, 2),
	"measurement_period" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conditional_scholarship_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"academic_year" text NOT NULL,
	"offers_conditional_scholarships" boolean,
	"students_receiving" integer,
	"reduced_or_eliminated" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost_of_attendance_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"academic_year" text NOT NULL,
	"component" "cost_component" NOT NULL,
	"label" text NOT NULL,
	"amount" numeric(10, 0),
	"track" "program_track" DEFAULT 'full_time' NOT NULL,
	"residency" "residency" DEFAULT 'any' NOT NULL,
	"is_school_estimate" boolean DEFAULT true NOT NULL,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coa_nonnegative" CHECK (("cost_of_attendance_components"."amount" is null or "cost_of_attendance_components"."amount" >= 0))
);
--> statement-breakpoint
CREATE TABLE "curricular_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"course_titles_beyond_first_year" integer,
	"clinic_positions_available" integer,
	"clinic_positions_filled" integer,
	"field_placements_filled" integer,
	"simulation_positions_available" integer,
	"simulation_positions_filled" integer,
	"co_curricular_offerings" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employment_outcomes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"dimension" text NOT NULL,
	"category" text NOT NULL,
	"label" text NOT NULL,
	"ft_lt" integer,
	"ft_st" integer,
	"pt_lt" integer,
	"pt_st" integer,
	"total" integer,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employment_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"graduation_year" integer NOT NULL,
	"total_graduates" integer,
	"employed_in_foreign_countries" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrollment_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"total_jd" integer,
	"jd1" integer,
	"jd2" integer,
	"jd3" integer,
	"jd4" integer,
	"jd_degrees_awarded" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faculty_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"full_time_faculty" integer,
	"non_full_time_faculty" integer,
	"total_faculty" integer,
	"total_librarians" integer,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "law_school_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"alias" text NOT NULL,
	"normalized" text NOT NULL,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "law_schools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"aba_school_code" integer,
	"name" text NOT NULL,
	"aba_list_name" text,
	"aba_disclosure_name" text,
	"street_address" text,
	"city" text,
	"state" text,
	"postal_code" text,
	"phone" text,
	"website_url" text,
	"admissions_url" text,
	"financial_aid_url" text,
	"institution_type" "institution_type",
	"approval_year" integer,
	"accreditation_status" "accreditation_status" NOT NULL,
	"directory_status" "directory_status" DEFAULT 'active' NOT NULL,
	"offers_part_time" boolean,
	"offers_full_time" boolean,
	"offers_distance_jd" boolean,
	"religious_affiliation" boolean,
	"independent_school" boolean,
	"identity_snapshot_id" uuid,
	"list_snapshot_id" uuid,
	"search_text" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "law_schools_slug_unique" UNIQUE("slug"),
	CONSTRAINT "law_schools_aba_school_code_unique" UNIQUE("aba_school_code")
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"kind" "program_kind" NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"partner_degree" text,
	"url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scholarship_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"cohort" "cohort" NOT NULL,
	"total_students" integer,
	"receiving_grants" integer,
	"receiving_grants_pct" numeric(6, 2),
	"less_than_half" integer,
	"less_than_half_pct" numeric(6, 2),
	"half_to_full" integer,
	"half_to_full_pct" numeric(6, 2),
	"full_tuition" integer,
	"full_tuition_pct" numeric(6, 2),
	"more_than_full" integer,
	"more_than_full_pct" numeric(6, 2),
	"grant_25" numeric(10, 0),
	"grant_50" numeric(10, 0),
	"grant_75" numeric(10, 0),
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfer_statistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"transfers_in" integer,
	"transfers_out" integer,
	"transfer_gpa_25" numeric(4, 2),
	"transfer_gpa_50" numeric(4, 2),
	"transfer_gpa_75" numeric(4, 2),
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tuition_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"report_year" integer NOT NULL,
	"academic_year" text NOT NULL,
	"track" "program_track" NOT NULL,
	"residency" "residency" NOT NULL,
	"basis" "tuition_basis" NOT NULL,
	"tuition" numeric(10, 0),
	"fees" numeric(10, 0),
	"tuition_guarantee" boolean,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tuition_nonnegative" CHECK (("tuition_costs"."tuition" is null or "tuition_costs"."tuition" >= 0))
);
--> statement-breakpoint
CREATE TABLE "admin_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" text,
	"action" text NOT NULL,
	"entity_table" text,
	"entity_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidate_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid,
	"law_school_id" uuid,
	"entity_table" text NOT NULL,
	"entity_key" jsonb NOT NULL,
	"field" text NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"snapshot_id" uuid,
	"evidence_excerpt" text,
	"confidence" real,
	"validation_passed" boolean NOT NULL,
	"validation_errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "change_status" NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawl_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"url" text NOT NULL,
	"kind" text NOT NULL,
	"adapter" text DEFAULT 'generic_admissions_v1' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"discovered_via" text,
	"robots_allowed" boolean,
	"last_fetched_at" timestamp with time zone,
	"last_http_status" integer,
	"last_success_at" timestamp with time zone,
	"last_parse_at" timestamp with time zone,
	"last_canonical_update_at" timestamp with time zone,
	"last_content_hash" text,
	"last_error" text,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"organization" text NOT NULL,
	"title" text NOT NULL,
	"homepage_url" text NOT NULL,
	"description" text,
	"usage_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_sources_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "ingestion_errors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"law_school_id" uuid,
	"source_url" text,
	"stage" text NOT NULL,
	"code" text NOT NULL,
	"message" text NOT NULL,
	"http_status" integer,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ingestion_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job" "ingestion_job" NOT NULL,
	"status" "run_status" DEFAULT 'running' NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dry_run" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"records_seen" integer DEFAULT 0 NOT NULL,
	"records_inserted" integer DEFAULT 0 NOT NULL,
	"records_updated" integer DEFAULT 0 NOT NULL,
	"records_unchanged" integer DEFAULT 0 NOT NULL,
	"candidates_created" integer DEFAULT 0 NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"triggered_by" text DEFAULT 'cli' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "manual_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid,
	"entity_table" text NOT NULL,
	"entity_id" text NOT NULL,
	"field" text NOT NULL,
	"previous_value" jsonb,
	"new_value" jsonb,
	"reason" text NOT NULL,
	"source_url" text NOT NULL,
	"allow_auto_replace" boolean DEFAULT false NOT NULL,
	"admin_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "record_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid,
	"entity_table" text NOT NULL,
	"entity_id" text NOT NULL,
	"field" text NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"snapshot_id" uuid,
	"candidate_change_id" uuid,
	"manual_override_id" uuid,
	"applied_by" text NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"data_source_id" uuid NOT NULL,
	"law_school_id" uuid,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	"http_status" integer,
	"content_type" text,
	"content_hash" text,
	"byte_size" integer,
	"effective_year" integer,
	"effective_cycle" text,
	"parser_version" text,
	"raw_content" "bytea",
	"raw_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid,
	"entity_table" text NOT NULL,
	"entity_id" text NOT NULL,
	"status" "verification_status" NOT NULL,
	"method" text NOT NULL,
	"checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"verified_by" text NOT NULL,
	"snapshot_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admissions_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"entry_year" integer NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	CONSTRAINT "admissions_cycles_label_unique" UNIQUE("label"),
	CONSTRAINT "admissions_cycles_entry_year_unique" UNIQUE("entry_year")
);
--> statement-breakpoint
CREATE TABLE "admissions_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"track" "program_track" DEFAULT 'full_time' NOT NULL,
	"application_fee" numeric(8, 2),
	"fee_waiver_info" text,
	"cas_required" boolean,
	"resume_required" boolean,
	"character_fitness_questions" boolean,
	"addendum_guidance" text,
	"interview_policy" text,
	"video_interview" boolean,
	"transcript_requirements" text,
	"international_requirements" text,
	"english_proficiency" text,
	"reapplication_policy" text,
	"transfer_info" text,
	"visiting_info" text,
	"rolling_admissions" boolean,
	"application_url" text,
	"admissions_contact_url" text,
	"financial_aid_url" text,
	"source_url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_fee_nonnegative" CHECK (("admissions_requirements"."application_fee" is null or "admissions_requirements"."application_fee" >= 0))
);
--> statement-breakpoint
CREATE TABLE "application_deadlines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"track" "program_track" DEFAULT 'full_time' NOT NULL,
	"kind" "deadline_kind" NOT NULL,
	"label" text NOT NULL,
	"deadline_date" date NOT NULL,
	"deadline_time" time,
	"time_zone" text,
	"binding" boolean,
	"notes" text,
	"source_url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "essay_prompts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"kind" "essay_kind" NOT NULL,
	"title" text NOT NULL,
	"requirement" "requirement_level" NOT NULL,
	"prompt_text" text,
	"page_limit" numeric(4, 1),
	"word_limit" integer,
	"character_limit" integer,
	"formatting_notes" text,
	"source_url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recommendation_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"required_count" integer,
	"minimum_count" integer,
	"maximum_count" integer,
	"preferred_recommenders" text,
	"notes" text,
	"source_url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recommendation_counts_ordered" CHECK (("recommendation_requirements"."minimum_count" is null or "recommendation_requirements"."maximum_count" is null or "recommendation_requirements"."minimum_count" <= "recommendation_requirements"."maximum_count"))
);
--> statement-breakpoint
CREATE TABLE "test_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"test" "test_kind" NOT NULL,
	"accepted" boolean NOT NULL,
	"timing_notes" text,
	"notes" text,
	"source_url" text,
	"snapshot_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"parser_version" text,
	"confidence" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admissions_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"application_id" uuid NOT NULL,
	"outcome" "decision_outcome" NOT NULL,
	"decision_date" date,
	"deposit_deadline" date,
	"deposit_amount" numeric(10, 2),
	"deposit_paid" boolean DEFAULT false NOT NULL,
	"deposit_paid_on" date,
	"second_deposit_deadline" date,
	"second_deposit_amount" numeric(10, 2),
	"withdrawal_date" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_decisions_application_id_unique" UNIQUE("application_id"),
	CONSTRAINT "deposit_nonnegative" CHECK (("admissions_decisions"."deposit_amount" is null or "admissions_decisions"."deposit_amount" >= 0))
);
--> statement-breakpoint
CREATE TABLE "applicant_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"full_name" text,
	"graduation_year" integer,
	"undergraduate_institution" text,
	"undergraduate_major" text,
	"cas_gpa" numeric(4, 2),
	"self_reported_gpa" numeric(4, 2),
	"cycle_id" uuid,
	"preferred_regions" text[] DEFAULT '{}'::text[] NOT NULL,
	"preferred_states" text[] DEFAULT '{}'::text[] NOT NULL,
	"career_interests" text[] DEFAULT '{}'::text[] NOT NULL,
	"ft_pt_preference" "ft_pt_preference",
	"desired_start_year" integer,
	"annual_budget" numeric(10, 0),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_gpa_range" CHECK (("applicant_profiles"."cas_gpa" is null or "applicant_profiles"."cas_gpa" between 0 and 4.33)),
	CONSTRAINT "profile_sr_gpa_range" CHECK (("applicant_profiles"."self_reported_gpa" is null or "applicant_profiles"."self_reported_gpa" between 0 and 4.33))
);
--> statement-breakpoint
CREATE TABLE "applicant_test_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"test" text NOT NULL,
	"lsat_score" integer,
	"gre_verbal" integer,
	"gre_quant" integer,
	"gre_writing" numeric(2, 1),
	"test_date" date,
	"is_planned" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_kind" CHECK ("applicant_test_scores"."test" in ('lsat','gre')),
	CONSTRAINT "lsat_range" CHECK (("applicant_test_scores"."lsat_score" is null or "applicant_test_scores"."lsat_score" between 120 and 180)),
	CONSTRAINT "gre_verbal_range" CHECK (("applicant_test_scores"."gre_verbal" is null or "applicant_test_scores"."gre_verbal" between 130 and 170)),
	CONSTRAINT "gre_quant_range" CHECK (("applicant_test_scores"."gre_quant" is null or "applicant_test_scores"."gre_quant" between 130 and 170)),
	CONSTRAINT "gre_writing_range" CHECK (("applicant_test_scores"."gre_writing" is null or "applicant_test_scores"."gre_writing" between 0 and 6))
);
--> statement-breakpoint
CREATE TABLE "application_checklist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"application_id" uuid NOT NULL,
	"source" "checklist_source" NOT NULL,
	"requirement_key" text,
	"title" text NOT NULL,
	"description" text,
	"status" "checklist_status" DEFAULT 'not_started' NOT NULL,
	"due_date" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "application_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"application_id" uuid NOT NULL,
	"from_status" "application_status",
	"to_status" "application_status" NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"law_school_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"track" "program_track" DEFAULT 'full_time' NOT NULL,
	"status" "application_status" DEFAULT 'planning' NOT NULL,
	"early_decision" boolean DEFAULT false NOT NULL,
	"submitted_on" date,
	"completed_on" date,
	"application_fee" numeric(8, 2),
	"fee_waived" boolean DEFAULT false NOT NULL,
	"fee_paid" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "essay_school_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"essay_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"essay_prompt_id" uuid,
	"complete" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "essay_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"essay_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"content" text NOT NULL,
	"word_count" integer NOT NULL,
	"character_count" integer NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recommendation_tracking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"recommender_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"assigned" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recommenders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"relationship" text,
	"organization" text,
	"email" text,
	"status" "recommendation_status" DEFAULT 'planned' NOT NULL,
	"requested_on" date,
	"target_date" date,
	"completed_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_school_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"saved_school_id" uuid NOT NULL,
	"from_status" "saved_school_status",
	"to_status" "saved_school_status" NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_schools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"law_school_id" uuid NOT NULL,
	"status" "saved_school_status" DEFAULT 'researching' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_deadlines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"application_id" uuid,
	"law_school_id" uuid,
	"official_deadline_id" uuid,
	"source" "user_deadline_source" DEFAULT 'user' NOT NULL,
	"kind" "deadline_kind" NOT NULL,
	"title" text NOT NULL,
	"due_date" date NOT NULL,
	"due_time" time,
	"time_zone" text,
	"notes" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" "document_kind" NOT NULL,
	"title" text NOT NULL,
	"original_file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"application_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_documents_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "document_size_limit" CHECK ("user_documents"."byte_size" > 0 and "user_documents"."byte_size" <= 10485760)
);
--> statement-breakpoint
CREATE TABLE "user_essays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"kind" "essay_kind" NOT NULL,
	"custom_kind" text,
	"is_master" boolean DEFAULT false NOT NULL,
	"prompt_text" text,
	"source_url" text,
	"word_limit" integer,
	"character_limit" integer,
	"page_limit" numeric(4, 1),
	"status" "essay_status" DEFAULT 'not_started' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"law_school_id" uuid,
	"application_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_scholarship_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"application_id" uuid NOT NULL,
	"name" text,
	"type" "scholarship_type" NOT NULL,
	"annual_amount" numeric(10, 0) NOT NULL,
	"years" integer DEFAULT 3 NOT NULL,
	"is_conditional" boolean DEFAULT false NOT NULL,
	"condition_details" text,
	"renewal_conditions" text,
	"offered_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scholarship_nonnegative" CHECK ("user_scholarship_offers"."annual_amount" >= 0),
	CONSTRAINT "scholarship_years" CHECK ("user_scholarship_offers"."years" between 1 and 6)
);
--> statement-breakpoint
ALTER TABLE "auth_account" ADD CONSTRAINT "auth_account_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aba509_basics" ADD CONSTRAINT "aba509_basics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aba509_basics" ADD CONSTRAINT "aba509_basics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accreditation_records" ADD CONSTRAINT "accreditation_records_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accreditation_records" ADD CONSTRAINT "accreditation_records_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_statistics" ADD CONSTRAINT "admissions_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_statistics" ADD CONSTRAINT "admissions_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attrition_statistics" ADD CONSTRAINT "attrition_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attrition_statistics" ADD CONSTRAINT "attrition_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bar_passage_outcomes" ADD CONSTRAINT "bar_passage_outcomes_report_id_bar_passage_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."bar_passage_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bar_passage_reports" ADD CONSTRAINT "bar_passage_reports_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bar_passage_reports" ADD CONSTRAINT "bar_passage_reports_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_scholarship_statistics" ADD CONSTRAINT "conditional_scholarship_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_scholarship_statistics" ADD CONSTRAINT "conditional_scholarship_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_of_attendance_components" ADD CONSTRAINT "cost_of_attendance_components_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_of_attendance_components" ADD CONSTRAINT "cost_of_attendance_components_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curricular_statistics" ADD CONSTRAINT "curricular_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curricular_statistics" ADD CONSTRAINT "curricular_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_outcomes" ADD CONSTRAINT "employment_outcomes_report_id_employment_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."employment_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_reports" ADD CONSTRAINT "employment_reports_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_reports" ADD CONSTRAINT "employment_reports_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment_statistics" ADD CONSTRAINT "enrollment_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment_statistics" ADD CONSTRAINT "enrollment_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_statistics" ADD CONSTRAINT "faculty_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_statistics" ADD CONSTRAINT "faculty_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "law_school_aliases" ADD CONSTRAINT "law_school_aliases_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "law_schools" ADD CONSTRAINT "law_schools_identity_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("identity_snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "law_schools" ADD CONSTRAINT "law_schools_list_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("list_snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_statistics" ADD CONSTRAINT "scholarship_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_statistics" ADD CONSTRAINT "scholarship_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_statistics" ADD CONSTRAINT "transfer_statistics_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_statistics" ADD CONSTRAINT "transfer_statistics_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tuition_costs" ADD CONSTRAINT "tuition_costs_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tuition_costs" ADD CONSTRAINT "tuition_costs_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_id_auth_user_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_changes" ADD CONSTRAINT "candidate_changes_run_id_ingestion_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."ingestion_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_changes" ADD CONSTRAINT "candidate_changes_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_changes" ADD CONSTRAINT "candidate_changes_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_changes" ADD CONSTRAINT "candidate_changes_reviewed_by_auth_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crawl_targets" ADD CONSTRAINT "crawl_targets_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_errors" ADD CONSTRAINT "ingestion_errors_run_id_ingestion_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."ingestion_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_errors" ADD CONSTRAINT "ingestion_errors_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_overrides" ADD CONSTRAINT "manual_overrides_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_overrides" ADD CONSTRAINT "manual_overrides_admin_id_auth_user_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_overrides" ADD CONSTRAINT "manual_overrides_revoked_by_auth_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_revisions" ADD CONSTRAINT "record_revisions_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_revisions" ADD CONSTRAINT "record_revisions_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_revisions" ADD CONSTRAINT "record_revisions_candidate_change_id_candidate_changes_id_fk" FOREIGN KEY ("candidate_change_id") REFERENCES "public"."candidate_changes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_data_source_id_data_sources_id_fk" FOREIGN KEY ("data_source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_requirements" ADD CONSTRAINT "admissions_requirements_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_requirements" ADD CONSTRAINT "admissions_requirements_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_requirements" ADD CONSTRAINT "admissions_requirements_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_deadlines" ADD CONSTRAINT "application_deadlines_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_deadlines" ADD CONSTRAINT "application_deadlines_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_deadlines" ADD CONSTRAINT "application_deadlines_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_prompts" ADD CONSTRAINT "essay_prompts_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_prompts" ADD CONSTRAINT "essay_prompts_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_prompts" ADD CONSTRAINT "essay_prompts_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_requirements" ADD CONSTRAINT "recommendation_requirements_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_requirements" ADD CONSTRAINT "recommendation_requirements_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_requirements" ADD CONSTRAINT "recommendation_requirements_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_policies" ADD CONSTRAINT "test_policies_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_policies" ADD CONSTRAINT "test_policies_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_policies" ADD CONSTRAINT "test_policies_snapshot_id_source_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."source_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_decisions" ADD CONSTRAINT "admissions_decisions_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions_decisions" ADD CONSTRAINT "admissions_decisions_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applicant_profiles" ADD CONSTRAINT "applicant_profiles_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applicant_profiles" ADD CONSTRAINT "applicant_profiles_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applicant_test_scores" ADD CONSTRAINT "applicant_test_scores_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_checklist_items" ADD CONSTRAINT "application_checklist_items_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_checklist_items" ADD CONSTRAINT "application_checklist_items_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_status_history" ADD CONSTRAINT "application_status_history_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_status_history" ADD CONSTRAINT "application_status_history_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_cycle_id_admissions_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."admissions_cycles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_school_links" ADD CONSTRAINT "essay_school_links_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_school_links" ADD CONSTRAINT "essay_school_links_essay_id_user_essays_id_fk" FOREIGN KEY ("essay_id") REFERENCES "public"."user_essays"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_school_links" ADD CONSTRAINT "essay_school_links_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_school_links" ADD CONSTRAINT "essay_school_links_essay_prompt_id_essay_prompts_id_fk" FOREIGN KEY ("essay_prompt_id") REFERENCES "public"."essay_prompts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_versions" ADD CONSTRAINT "essay_versions_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_versions" ADD CONSTRAINT "essay_versions_essay_id_user_essays_id_fk" FOREIGN KEY ("essay_id") REFERENCES "public"."user_essays"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_tracking" ADD CONSTRAINT "recommendation_tracking_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_tracking" ADD CONSTRAINT "recommendation_tracking_recommender_id_recommenders_id_fk" FOREIGN KEY ("recommender_id") REFERENCES "public"."recommenders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_tracking" ADD CONSTRAINT "recommendation_tracking_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommenders" ADD CONSTRAINT "recommenders_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_school_status_history" ADD CONSTRAINT "saved_school_status_history_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_school_status_history" ADD CONSTRAINT "saved_school_status_history_saved_school_id_saved_schools_id_fk" FOREIGN KEY ("saved_school_id") REFERENCES "public"."saved_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_schools" ADD CONSTRAINT "saved_schools_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_schools" ADD CONSTRAINT "saved_schools_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_deadlines" ADD CONSTRAINT "user_deadlines_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_deadlines" ADD CONSTRAINT "user_deadlines_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_deadlines" ADD CONSTRAINT "user_deadlines_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_deadlines" ADD CONSTRAINT "user_deadlines_official_deadline_id_application_deadlines_id_fk" FOREIGN KEY ("official_deadline_id") REFERENCES "public"."application_deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_documents" ADD CONSTRAINT "user_documents_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_documents" ADD CONSTRAINT "user_documents_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_essays" ADD CONSTRAINT "user_essays_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_notes" ADD CONSTRAINT "user_notes_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_notes" ADD CONSTRAINT "user_notes_law_school_id_law_schools_id_fk" FOREIGN KEY ("law_school_id") REFERENCES "public"."law_schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_notes" ADD CONSTRAINT "user_notes_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_scholarship_offers" ADD CONSTRAINT "user_scholarship_offers_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_scholarship_offers" ADD CONSTRAINT "user_scholarship_offers_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_account_user_idx" ON "auth_account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_session_user_idx" ON "auth_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_verification_identifier_idx" ON "auth_verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "aba509_basics_uq" ON "aba509_basics" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE INDEX "accreditation_records_school_idx" ON "accreditation_records" USING btree ("law_school_id","observed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_statistics_uq" ON "admissions_statistics" USING btree ("law_school_id","report_year","cohort");--> statement-breakpoint
CREATE INDEX "admissions_statistics_year_idx" ON "admissions_statistics" USING btree ("report_year","cohort");--> statement-breakpoint
CREATE UNIQUE INDEX "attrition_statistics_uq" ON "attrition_statistics" USING btree ("law_school_id","report_year","jd_level");--> statement-breakpoint
CREATE UNIQUE INDEX "bar_passage_outcomes_uq" ON "bar_passage_outcomes" USING btree ("report_id","jurisdiction");--> statement-breakpoint
CREATE UNIQUE INDEX "bar_passage_reports_uq" ON "bar_passage_reports" USING btree ("law_school_id","report_year","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "conditional_scholarship_uq" ON "conditional_scholarship_statistics" USING btree ("law_school_id","report_year","academic_year");--> statement-breakpoint
CREATE UNIQUE INDEX "coa_components_uq" ON "cost_of_attendance_components" USING btree ("law_school_id","academic_year","component","track","residency","label");--> statement-breakpoint
CREATE UNIQUE INDEX "curricular_statistics_uq" ON "curricular_statistics" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE UNIQUE INDEX "employment_outcomes_uq" ON "employment_outcomes" USING btree ("report_id","dimension","category");--> statement-breakpoint
CREATE UNIQUE INDEX "employment_reports_uq" ON "employment_reports" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE UNIQUE INDEX "enrollment_statistics_uq" ON "enrollment_statistics" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE UNIQUE INDEX "faculty_statistics_uq" ON "faculty_statistics" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE UNIQUE INDEX "law_school_aliases_uq" ON "law_school_aliases" USING btree ("law_school_id","normalized");--> statement-breakpoint
CREATE INDEX "law_school_aliases_norm_idx" ON "law_school_aliases" USING btree ("normalized");--> statement-breakpoint
CREATE INDEX "law_schools_state_idx" ON "law_schools" USING btree ("state");--> statement-breakpoint
CREATE INDEX "law_schools_status_idx" ON "law_schools" USING btree ("accreditation_status","directory_status");--> statement-breakpoint
CREATE INDEX "law_schools_search_idx" ON "law_schools" USING gin (to_tsvector('english', coalesce("search_text", '')));--> statement-breakpoint
CREATE UNIQUE INDEX "programs_uq" ON "programs" USING btree ("law_school_id","kind","name");--> statement-breakpoint
CREATE INDEX "programs_kind_idx" ON "programs" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "programs_search_idx" ON "programs" USING gin (to_tsvector('english', "name" || ' ' || coalesce("description", '')));--> statement-breakpoint
CREATE UNIQUE INDEX "scholarship_statistics_uq" ON "scholarship_statistics" USING btree ("law_school_id","report_year","cohort");--> statement-breakpoint
CREATE UNIQUE INDEX "transfer_statistics_uq" ON "transfer_statistics" USING btree ("law_school_id","report_year");--> statement-breakpoint
CREATE UNIQUE INDEX "tuition_costs_uq" ON "tuition_costs" USING btree ("law_school_id","academic_year","track","residency","basis");--> statement-breakpoint
CREATE INDEX "admin_audit_log_created_idx" ON "admin_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "candidate_changes_status_idx" ON "candidate_changes" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "candidate_changes_school_idx" ON "candidate_changes" USING btree ("law_school_id");--> statement-breakpoint
CREATE INDEX "candidate_changes_entity_idx" ON "candidate_changes" USING btree ("entity_table","field");--> statement-breakpoint
CREATE UNIQUE INDEX "crawl_targets_school_url_uq" ON "crawl_targets" USING btree ("law_school_id","url");--> statement-breakpoint
CREATE INDEX "ingestion_errors_run_idx" ON "ingestion_errors" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "ingestion_errors_school_idx" ON "ingestion_errors" USING btree ("law_school_id");--> statement-breakpoint
CREATE INDEX "ingestion_errors_open_idx" ON "ingestion_errors" USING btree ("resolved_at");--> statement-breakpoint
CREATE INDEX "ingestion_runs_job_idx" ON "ingestion_runs" USING btree ("job","started_at");--> statement-breakpoint
CREATE INDEX "manual_overrides_entity_idx" ON "manual_overrides" USING btree ("entity_table","entity_id","field");--> statement-breakpoint
CREATE INDEX "record_revisions_entity_idx" ON "record_revisions" USING btree ("entity_table","entity_id","applied_at");--> statement-breakpoint
CREATE INDEX "source_snapshots_source_idx" ON "source_snapshots" USING btree ("data_source_id","retrieved_at");--> statement-breakpoint
CREATE INDEX "source_snapshots_school_idx" ON "source_snapshots" USING btree ("law_school_id");--> statement-breakpoint
CREATE INDEX "source_snapshots_hash_idx" ON "source_snapshots" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "verification_records_entity_idx" ON "verification_records" USING btree ("entity_table","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_requirements_uq" ON "admissions_requirements" USING btree ("law_school_id","cycle_id","track");--> statement-breakpoint
CREATE UNIQUE INDEX "application_deadlines_uq" ON "application_deadlines" USING btree ("law_school_id","cycle_id","track","kind","label");--> statement-breakpoint
CREATE INDEX "application_deadlines_date_idx" ON "application_deadlines" USING btree ("deadline_date");--> statement-breakpoint
CREATE UNIQUE INDEX "essay_prompts_uq" ON "essay_prompts" USING btree ("law_school_id","cycle_id","kind","title");--> statement-breakpoint
CREATE UNIQUE INDEX "recommendation_requirements_uq" ON "recommendation_requirements" USING btree ("law_school_id","cycle_id");--> statement-breakpoint
CREATE UNIQUE INDEX "test_policies_uq" ON "test_policies" USING btree ("law_school_id","cycle_id","test");--> statement-breakpoint
CREATE INDEX "applicant_test_scores_user_idx" ON "applicant_test_scores" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "checklist_items_app_idx" ON "application_checklist_items" USING btree ("application_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "checklist_items_req_uq" ON "application_checklist_items" USING btree ("application_id","requirement_key");--> statement-breakpoint
CREATE INDEX "application_status_history_idx" ON "application_status_history" USING btree ("application_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "applications_uq" ON "applications" USING btree ("user_id","law_school_id","cycle_id","track");--> statement-breakpoint
CREATE INDEX "applications_user_idx" ON "applications" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "essay_school_links_uq" ON "essay_school_links" USING btree ("essay_id","application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "essay_versions_uq" ON "essay_versions" USING btree ("essay_id","version_number");--> statement-breakpoint
CREATE UNIQUE INDEX "recommendation_tracking_uq" ON "recommendation_tracking" USING btree ("recommender_id","application_id");--> statement-breakpoint
CREATE INDEX "recommenders_user_idx" ON "recommenders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "saved_school_status_history_idx" ON "saved_school_status_history" USING btree ("saved_school_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_schools_uq" ON "saved_schools" USING btree ("user_id","law_school_id");--> statement-breakpoint
CREATE INDEX "user_deadlines_user_idx" ON "user_deadlines" USING btree ("user_id","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "user_deadlines_official_uq" ON "user_deadlines" USING btree ("user_id","official_deadline_id");--> statement-breakpoint
CREATE INDEX "user_documents_user_idx" ON "user_documents" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "user_essays_user_idx" ON "user_essays" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "user_notes_user_idx" ON "user_notes" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "user_scholarship_offers_app_idx" ON "user_scholarship_offers" USING btree ("application_id");