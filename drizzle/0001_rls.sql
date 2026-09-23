-- Row-level security for private applicant data.
--
-- User-scoped requests run inside a transaction that executes
--   SELECT set_config('app.user_id', <session user id>, true);
--   SET LOCAL ROLE prelaw_app_user;
-- (see src/lib/db/user-scope.ts). Policies below restrict every private table to rows whose
-- user_id equals that setting, so an application bug that forgets a WHERE clause still cannot
-- read or write another user's data. The table-owner role used by ingestion/admin code is not
-- subject to these policies (RLS is enabled but not FORCEd).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'prelaw_app_user') THEN
    CREATE ROLE prelaw_app_user NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
GRANT prelaw_app_user TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO prelaw_app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_user_id() TO prelaw_app_user;
--> statement-breakpoint
-- Public reference data: read-only for user-scoped sessions.
GRANT SELECT ON
  law_schools, law_school_aliases, accreditation_records, aba509_basics, admissions_statistics,
  enrollment_statistics, scholarship_statistics, conditional_scholarship_statistics, tuition_costs,
  cost_of_attendance_components, attrition_statistics, transfer_statistics, faculty_statistics,
  curricular_statistics, employment_reports, employment_outcomes, bar_passage_reports,
  bar_passage_outcomes, programs, admissions_cycles, admissions_requirements, application_deadlines,
  essay_prompts, test_policies, recommendation_requirements, data_sources, source_snapshots,
  record_revisions
TO prelaw_app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  applicant_profiles, applicant_test_scores, saved_schools, saved_school_status_history,
  applications, application_status_history, application_checklist_items, user_essays,
  essay_versions, essay_school_links, recommenders, recommendation_tracking, user_documents,
  user_deadlines, admissions_decisions, user_scholarship_offers, user_notes
TO prelaw_app_user;
--> statement-breakpoint
-- Tables whose rows reference only the owner.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'applicant_profiles', 'applicant_test_scores', 'saved_schools', 'applications',
    'user_essays', 'recommenders'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_owner', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO prelaw_app_user
         USING (user_id = app_current_user_id())
         WITH CHECK (user_id = app_current_user_id())',
      t || '_owner', t);
  END LOOP;
END
$$;
--> statement-breakpoint
-- Child tables: the owner must match AND every referenced parent must also belong to the owner.
-- (Foreign-key checks bypass RLS, so without these clauses a user could attach rows to another
-- user's application id even though they could never read it.)
ALTER TABLE saved_school_status_history ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY saved_school_status_history_owner ON saved_school_status_history FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM saved_schools s WHERE s.id = saved_school_id));
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'application_status_history', 'application_checklist_items', 'admissions_decisions',
    'user_scholarship_offers'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_owner', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO prelaw_app_user
         USING (user_id = app_current_user_id())
         WITH CHECK (user_id = app_current_user_id()
           AND EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id))',
      t || '_owner', t);
  END LOOP;
END
$$;
--> statement-breakpoint
ALTER TABLE essay_versions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY essay_versions_owner ON essay_versions FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM user_essays e WHERE e.id = essay_id));
--> statement-breakpoint
ALTER TABLE essay_school_links ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY essay_school_links_owner ON essay_school_links FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM user_essays e WHERE e.id = essay_id)
    AND EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id));
--> statement-breakpoint
ALTER TABLE recommendation_tracking ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY recommendation_tracking_owner ON recommendation_tracking FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM recommenders r WHERE r.id = recommender_id)
    AND EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id));
--> statement-breakpoint
-- Tables with an optional application reference.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_documents', 'user_deadlines', 'user_notes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_owner', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO prelaw_app_user
         USING (user_id = app_current_user_id())
         WITH CHECK (user_id = app_current_user_id()
           AND (application_id IS NULL
                OR EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id)))',
      t || '_owner', t);
  END LOOP;
END
$$;
