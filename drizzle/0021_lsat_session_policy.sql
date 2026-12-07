-- Fix the lsat_study_sessions owner policy from 0013.
--
-- Its WITH CHECK read lsat_study_sessions from inside a policy on lsat_study_sessions, which
-- Postgres rejects with "infinite recursion detected in policy" (42P17), so no study session
-- could be inserted or updated through withUserScope. The subquery also compared the column with
-- itself (r.id = r.rescheduled_from_id) instead of with the new row.
--
-- The rescheduled-from check now goes through a SECURITY DEFINER helper that answers one
-- question only: does this session id belong to the current user?
CREATE OR REPLACE FUNCTION app_owns_lsat_session(session uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT app_current_user_id() IS NOT NULL AND EXISTS (
    SELECT 1 FROM lsat_study_sessions s
    WHERE s.id = session AND s.user_id = app_current_user_id())
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_owns_lsat_session(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_owns_lsat_session(uuid) TO prelaw_app_user;
--> statement-breakpoint
DROP POLICY IF EXISTS lsat_study_sessions_owner ON lsat_study_sessions;
--> statement-breakpoint
CREATE POLICY lsat_study_sessions_owner ON lsat_study_sessions FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (plan_id IS NULL OR EXISTS (SELECT 1 FROM lsat_study_plans p WHERE p.id = plan_id))
    AND (test_score_id IS NULL OR EXISTS (SELECT 1 FROM applicant_test_scores s WHERE s.id = test_score_id))
    AND (rescheduled_from_id IS NULL OR app_owns_lsat_session(rescheduled_from_id)));
