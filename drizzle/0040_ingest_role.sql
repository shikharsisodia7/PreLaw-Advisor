-- A limited role for the scheduled data jobs (GitHub Actions: data-refresh, data-jobs).
--
-- The jobs read and write public reference data only: schools, admissions facts, programs,
-- opportunities, scholarships, resources, sources, snapshots, the review queue and run logs.
-- They never need accounts, sessions or anything a student or advisor saved. A leaked CI
-- secret for this role can change public data (which still goes through review) but cannot
-- read student records, sign in as anyone or change the schema.
--
-- This migration creates the role without LOGIN. The site owner creates the login that CI
-- uses, outside the repository, as a member of it:
--   CREATE ROLE prelaw_refresh LOGIN PASSWORD '…' IN ROLE prelaw_ingest;
-- See docs/ingestion.md#scheduled-refresh.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'prelaw_ingest') THEN
    CREATE ROLE prelaw_ingest NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
GRANT prelaw_ingest TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO prelaw_ingest;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO prelaw_ingest;
--> statement-breakpoint
-- Public data tables (row security off) get full data access, except accounts and other
-- per-person tables. Tables with row security hold private data, except the public
-- directories listed below, which the jobs maintain and reach through their own policy.
DO $$
DECLARE
  t record;
  private_tables text[] := ARRAY[
    'auth_user', 'auth_session', 'auth_account', 'auth_verification',
    'user_roles', 'rate_limits', 'advisor_usage', 'admin_audit_log'
  ];
  ingest_rls_tables text[] := ARRAY[
    'external_scholarships', 'external_scholarship_checks', 'external_scholarship_revisions',
    'external_scholarship_practice_areas', 'legal_opportunities', 'opportunity_sources',
    'opportunity_candidates', 'opportunity_review_actions', 'opportunity_verifications',
    'opportunity_listing_revisions', 'library_resource_checks', 'ingestion_job_requests'
  ];
BEGIN
  FOR t IN SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' LOOP
    CONTINUE WHEN t.tablename = ANY (private_tables) OR t.tablename LIKE '\_\_drizzle%';
    CONTINUE WHEN t.rowsecurity AND NOT (t.tablename = ANY (ingest_rls_tables));
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO prelaw_ingest', t.tablename);
    IF t.rowsecurity THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t.tablename || '_ingest', t.tablename);
      EXECUTE format(
        'CREATE POLICY %I ON %I FOR ALL TO prelaw_ingest USING (true) WITH CHECK (true)',
        t.tablename || '_ingest', t.tablename);
    END IF;
  END LOOP;
END
$$;
--> statement-breakpoint
-- The public views (school directory, area evidence) read public tables only.
DO $$
DECLARE v record;
BEGIN
  FOR v IN SELECT viewname FROM pg_views WHERE schemaname = 'public' LOOP
    EXECUTE format('GRANT SELECT ON %I TO prelaw_ingest', v.viewname);
  END LOOP;
END
$$;
--> statement-breakpoint
-- Curated opportunity loads record who reviewed them; the jobs may add audit entries but not
-- read or change the log.
GRANT INSERT ON admin_audit_log TO prelaw_ingest;
