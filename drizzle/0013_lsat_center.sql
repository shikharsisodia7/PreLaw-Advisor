-- LSAT Center (2026-12). Additive only.
--
-- `applicant_test_scores` stays the single record of a test attempt. It gains the attempt kind
-- (official, practice, diagnostic, simulated), the test format (current, or the pre-August-2024
-- format with Analytical Reasoning), provider, test name, timing and status. Existing rows are
-- official attempts, which is what the profile page always recorded. Every score is
-- self-reported: there is no LSAC integration.
--
-- MPRE history uses the same table (test = 'mpre', scaled score 50-150).

ALTER TABLE applicant_test_scores
  ADD COLUMN IF NOT EXISTS attempt_kind text NOT NULL DEFAULT 'official',
  ADD COLUMN IF NOT EXISTS test_format text NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS test_name text,
  ADD COLUMN IF NOT EXISTS timed boolean,
  ADD COLUMN IF NOT EXISTS attempt_status text NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS writing_completed boolean,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS verification_source text,
  ADD COLUMN IF NOT EXISTS verified_on date,
  ADD COLUMN IF NOT EXISTS mpre_score integer;
--> statement-breakpoint
UPDATE applicant_test_scores SET attempt_status = 'scheduled' WHERE is_planned;
--> statement-breakpoint
ALTER TABLE applicant_test_scores DROP CONSTRAINT IF EXISTS test_kind;
--> statement-breakpoint
ALTER TABLE applicant_test_scores
  ADD CONSTRAINT test_kind CHECK (test in ('lsat','gre','mpre')),
  ADD CONSTRAINT test_attempt_kind CHECK (attempt_kind in ('official','practice','diagnostic','simulated')),
  ADD CONSTRAINT test_format_kind CHECK (test_format in ('current','pre_2024_with_ar','unknown')),
  ADD CONSTRAINT test_attempt_status CHECK (attempt_status in ('completed','incomplete','cancelled','absent','scheduled')),
  ADD CONSTRAINT mpre_range CHECK (mpre_score is null or mpre_score between 50 and 150),
  ADD CONSTRAINT test_notes_len CHECK (notes is null or char_length(notes) <= 4000),
  -- Only the LSAT has practice, diagnostic and simulated attempts here.
  ADD CONSTRAINT test_non_lsat_official CHECK (test = 'lsat' or attempt_kind = 'official');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS applicant_test_scores_kind_idx
  ON applicant_test_scores (user_id, test, attempt_kind, test_date);
--> statement-breakpoint
-- Section-level results for one attempt. Only what the student entered; nothing is derived.
CREATE TABLE lsat_section_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  test_score_id uuid NOT NULL REFERENCES applicant_test_scores(id) ON DELETE CASCADE,
  position smallint NOT NULL,
  section_type text NOT NULL,
  question_count smallint,
  correct_count smallint,
  unanswered_count smallint,
  time_spent_seconds integer,
  time_limit_seconds integer,
  completed boolean NOT NULL DEFAULT true,
  difficulty text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lsat_section_type CHECK (section_type in ('logical_reasoning','reading_comprehension','analytical_reasoning','unscored_variable')),
  CONSTRAINT lsat_section_position CHECK (position between 1 and 6),
  CONSTRAINT lsat_section_counts CHECK (
    (question_count is null or question_count between 1 and 40)
    and (correct_count is null or correct_count >= 0)
    and (unanswered_count is null or unanswered_count >= 0)
    and (question_count is null or correct_count is null or correct_count <= question_count)
    and (question_count is null or unanswered_count is null or correct_count is null
         or correct_count + unanswered_count <= question_count)),
  CONSTRAINT lsat_section_time CHECK (
    (time_spent_seconds is null or time_spent_seconds between 0 and 14400)
    and (time_limit_seconds is null or time_limit_seconds between 60 and 14400)),
  CONSTRAINT lsat_section_difficulty CHECK (difficulty is null or difficulty in ('easier','typical','harder')),
  CONSTRAINT lsat_section_notes_len CHECK (notes is null or char_length(notes) <= 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX lsat_section_results_uq ON lsat_section_results (test_score_id, position);
--> statement-breakpoint
CREATE INDEX lsat_section_results_user_idx ON lsat_section_results (user_id, section_type);
--> statement-breakpoint
-- One target per student.
CREATE TABLE lsat_targets (
  user_id text PRIMARY KEY REFERENCES auth_user(id) ON DELETE CASCADE,
  target_score integer,
  target_test_date date,
  baseline_score integer,
  weekly_hours numeric(4,1),
  preferred_days text[] NOT NULL DEFAULT '{}'::text[],
  priorities text[] NOT NULL DEFAULT '{}'::text[],
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lsat_target_range CHECK (target_score is null or target_score between 120 and 180),
  CONSTRAINT lsat_baseline_range CHECK (baseline_score is null or baseline_score between 120 and 180),
  CONSTRAINT lsat_weekly_hours CHECK (weekly_hours is null or weekly_hours between 0 and 80),
  CONSTRAINT lsat_target_notes_len CHECK (notes is null or char_length(notes) <= 2000)
);
--> statement-breakpoint
CREATE TABLE lsat_study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date,
  weekly_minutes_goal integer,
  status text NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lsat_plan_status CHECK (status in ('active','archived')),
  CONSTRAINT lsat_plan_dates CHECK (ends_on is null or ends_on >= starts_on),
  CONSTRAINT lsat_plan_goal CHECK (weekly_minutes_goal is null or weekly_minutes_goal between 0 and 4800),
  CONSTRAINT lsat_plan_name_len CHECK (char_length(name) between 1 and 120)
);
--> statement-breakpoint
CREATE INDEX lsat_study_plans_user_idx ON lsat_study_plans (user_id, status);
--> statement-breakpoint
CREATE TABLE lsat_study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES lsat_study_plans(id) ON DELETE SET NULL,
  scheduled_on date NOT NULL,
  activity text NOT NULL,
  section_type text,
  planned_minutes integer,
  actual_minutes integer,
  status text NOT NULL DEFAULT 'planned',
  rescheduled_from_id uuid REFERENCES lsat_study_sessions(id) ON DELETE SET NULL,
  test_score_id uuid REFERENCES applicant_test_scores(id) ON DELETE SET NULL,
  notes text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lsat_session_activity CHECK (activity in ('practice_test','section_practice','drill','review','reading','writing','other')),
  CONSTRAINT lsat_session_section CHECK (section_type is null or section_type in ('logical_reasoning','reading_comprehension','analytical_reasoning','unscored_variable')),
  CONSTRAINT lsat_session_status CHECK (status in ('planned','completed','missed','rescheduled','skipped')),
  CONSTRAINT lsat_session_minutes CHECK (
    (planned_minutes is null or planned_minutes between 0 and 960)
    and (actual_minutes is null or actual_minutes between 0 and 960)),
  CONSTRAINT lsat_session_notes_len CHECK (notes is null or char_length(notes) <= 2000)
);
--> statement-breakpoint
CREATE INDEX lsat_study_sessions_user_idx ON lsat_study_sessions (user_id, scheduled_on);
--> statement-breakpoint
-- Wrong-answer journal. Student-authored reflections and permitted metadata only: the form tells
-- students not to paste LSAT question text, and every free-text field is length-limited.
CREATE TABLE lsat_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  test_score_id uuid REFERENCES applicant_test_scores(id) ON DELETE SET NULL,
  test_name text,
  section_type text NOT NULL,
  question_number smallint,
  question_category text,
  mistake_type text,
  why_chosen text,
  correct_reasoning text,
  lesson text,
  reviewed boolean NOT NULL DEFAULT false,
  review_on date,
  last_reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lsat_journal_section CHECK (section_type in ('logical_reasoning','reading_comprehension','analytical_reasoning','unscored_variable')),
  CONSTRAINT lsat_journal_qnum CHECK (question_number is null or question_number between 1 and 40),
  CONSTRAINT lsat_journal_text_len CHECK (
    (why_chosen is null or char_length(why_chosen) <= 2000)
    and (correct_reasoning is null or char_length(correct_reasoning) <= 2000)
    and (lesson is null or char_length(lesson) <= 1000)
    and (test_name is null or char_length(test_name) <= 120))
);
--> statement-breakpoint
CREATE INDEX lsat_journal_entries_user_idx ON lsat_journal_entries (user_id, entry_date);
--> statement-breakpoint
CREATE INDEX lsat_journal_entries_category_idx ON lsat_journal_entries (user_id, section_type, question_category, mistake_type);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  lsat_section_results, lsat_targets, lsat_study_plans, lsat_study_sessions, lsat_journal_entries
TO prelaw_app_user;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lsat_targets', 'lsat_study_plans', 'lsat_journal_entries'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO prelaw_app_user
         USING (user_id = app_current_user_id())
         WITH CHECK (user_id = app_current_user_id())',
      t || '_owner', t);
  END LOOP;
END
$$;
--> statement-breakpoint
ALTER TABLE lsat_section_results ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lsat_section_results_owner ON lsat_section_results FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM applicant_test_scores s WHERE s.id = test_score_id));
--> statement-breakpoint
ALTER TABLE lsat_study_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lsat_study_sessions_owner ON lsat_study_sessions FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (plan_id IS NULL OR EXISTS (SELECT 1 FROM lsat_study_plans p WHERE p.id = plan_id))
    AND (test_score_id IS NULL OR EXISTS (SELECT 1 FROM applicant_test_scores s WHERE s.id = test_score_id))
    AND (rescheduled_from_id IS NULL OR EXISTS (SELECT 1 FROM lsat_study_sessions r WHERE r.id = rescheduled_from_id)));
--> statement-breakpoint
-- The journal may point at one of the student's own attempts only.
DROP POLICY IF EXISTS lsat_journal_entries_owner ON lsat_journal_entries;
--> statement-breakpoint
CREATE POLICY lsat_journal_entries_owner ON lsat_journal_entries FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (test_score_id IS NULL OR EXISTS (SELECT 1 FROM applicant_test_scores s WHERE s.id = test_score_id)));
