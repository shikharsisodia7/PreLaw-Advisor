-- Application portal completion (2026-12). Additive only; no existing row is changed.
--
-- 1. notification_preferences: which notification categories the student has turned off. One
--    row per student, owner-only under RLS. Absent row = every category on. Notifications are
--    still derived on request from the student's own records; nothing is stored or sent.
-- 2. recommendation_tracking.school_status: where one recommender's letter stands for one
--    school, as the student records it (LSAC assigns letters to schools, and PreLaw Advisor
--    cannot see LSAC). Existing rows default to 'to_assign'. The table's owner-only policy
--    (0001) already covers the new column.
-- 3. applicant_institutions (below).
CREATE TABLE notification_preferences (
  user_id text PRIMARY KEY REFERENCES auth_user(id) ON DELETE CASCADE,
  muted_categories text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_preferences_categories CHECK (muted_categories <@ ARRAY[
    'checklist','deadlines','recommenders','opportunities','status','lsat','advising','school_data'
  ]::text[])
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_preferences TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY notification_preferences_owner ON notification_preferences FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());
--> statement-breakpoint
ALTER TABLE recommendation_tracking ADD COLUMN IF NOT EXISTS school_status text NOT NULL DEFAULT 'to_assign';
--> statement-breakpoint
ALTER TABLE recommendation_tracking DROP CONSTRAINT IF EXISTS recommendation_tracking_school_status;
--> statement-breakpoint
ALTER TABLE recommendation_tracking ADD CONSTRAINT recommendation_tracking_school_status
  CHECK (school_status in ('to_assign','assigned_in_lsac','received'));
--> statement-breakpoint
-- 3. applicant_institutions: every college or university the student attended. LSAC's
--    Credential Assembly Service needs a transcript from each one; the status is what the
--    student records (PreLaw Advisor cannot see LSAC). Owner-only under RLS; not an advisor
--    sharing category.
CREATE TABLE applicant_institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  name text NOT NULL,
  location text,
  degree text,
  start_date date,
  end_date date,
  transcript_status text NOT NULL DEFAULT 'not_requested',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT applicant_institutions_transcript CHECK (transcript_status in
    ('not_requested','requested','received_by_lsac','not_needed')),
  CONSTRAINT applicant_institutions_text_len CHECK (
    char_length(name) between 1 and 200
    and (location is null or char_length(location) <= 200)
    and (degree is null or char_length(degree) <= 200)
    and (notes is null or char_length(notes) <= 2000)),
  CONSTRAINT applicant_institutions_dates CHECK (
    end_date is null or start_date is null or end_date >= start_date)
);
--> statement-breakpoint
CREATE INDEX applicant_institutions_user_idx ON applicant_institutions (user_id, start_date);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON applicant_institutions TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE applicant_institutions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY applicant_institutions_owner ON applicant_institutions FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());
