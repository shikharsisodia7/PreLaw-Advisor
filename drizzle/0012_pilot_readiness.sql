-- Pilot readiness (2026-10). Additive only: new tables and nullable columns, no existing row
-- or column is changed or removed, so the running release keeps working on this schema.

-- 509 Faculty Resources: gender and people-of-color counts as printed by the ABA.
ALTER TABLE faculty_statistics
  ADD COLUMN IF NOT EXISTS full_time_men integer,
  ADD COLUMN IF NOT EXISTS full_time_women integer,
  ADD COLUMN IF NOT EXISTS full_time_another_gender integer,
  ADD COLUMN IF NOT EXISTS full_time_gender_not_reported integer,
  ADD COLUMN IF NOT EXISTS full_time_people_of_color integer,
  ADD COLUMN IF NOT EXISTS non_full_time_men integer,
  ADD COLUMN IF NOT EXISTS non_full_time_women integer,
  ADD COLUMN IF NOT EXISTS non_full_time_another_gender integer,
  ADD COLUMN IF NOT EXISTS non_full_time_gender_not_reported integer,
  ADD COLUMN IF NOT EXISTS non_full_time_people_of_color integer;
--> statement-breakpoint
-- 509 JD Enrollment and Ethnicity, one row per school, report year and ABA group.
CREATE TABLE enrollment_demographics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  law_school_id uuid NOT NULL REFERENCES law_schools(id) ON DELETE CASCADE,
  report_year integer NOT NULL,
  "group" text NOT NULL,
  total integer,
  men integer,
  women integer,
  another_gender integer,
  gender_not_reported integer,
  jd1 integer,
  jd_degrees_awarded integer,
  snapshot_id uuid REFERENCES source_snapshots(id) ON DELETE RESTRICT,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  parser_version text,
  confidence real,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT enrollment_demographics_group CHECK ("group" in ('hispanic','american_indian','asian','black','native_hawaiian','multiracial','people_of_color','white','nonresident','unknown','total'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX enrollment_demographics_uq ON enrollment_demographics (law_school_id, report_year, "group");
--> statement-breakpoint
GRANT SELECT ON enrollment_demographics TO prelaw_app_user;
--> statement-breakpoint
-- Issue reports from the site and tasks from advisor feedback. Never read by user-scoped
-- sessions: RLS is on with no policy, and only server code using the owner role touches it.
CREATE TABLE issue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  origin text NOT NULL DEFAULT 'site_form',
  category text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  page_path text,
  law_school_id uuid REFERENCES law_schools(id) ON DELETE SET NULL,
  field text,
  title text,
  description text NOT NULL,
  source_url text,
  reporter_user_id text REFERENCES auth_user(id) ON DELETE SET NULL,
  external_ref text,
  feature_area text,
  priority text NOT NULL DEFAULT 'normal',
  duplicate_of_id uuid REFERENCES issue_reports(id) ON DELETE SET NULL,
  linked_candidate_change_id uuid REFERENCES candidate_changes(id) ON DELETE SET NULL,
  linked_record text,
  resolution_note text,
  resolved_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT issue_reports_category CHECK (category in ('incorrect_statistic','outdated_deadline','missing_specialization','incorrect_program','broken_source_link','website_bug','other')),
  CONSTRAINT issue_reports_status CHECK (status in ('new','under_review','resolved','duplicate','rejected')),
  CONSTRAINT issue_reports_origin CHECK (origin in ('site_form','advisor_feedback','transcript','internal')),
  CONSTRAINT issue_reports_priority CHECK (priority in ('low','normal','high')),
  CONSTRAINT issue_reports_description_len CHECK (char_length(description) between 1 and 4000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX issue_reports_number_uq ON issue_reports (number);
--> statement-breakpoint
CREATE INDEX issue_reports_status_idx ON issue_reports (status, created_at);
--> statement-breakpoint
CREATE INDEX issue_reports_school_idx ON issue_reports (law_school_id);
--> statement-breakpoint
ALTER TABLE issue_reports ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Data jobs requested from the admin console; drained by `npm run data:queue` on a trusted machine.
CREATE TABLE ingestion_job_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job text NOT NULL,
  law_school_id uuid REFERENCES law_schools(id) ON DELETE CASCADE,
  args jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued',
  reason text,
  requested_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  run_id uuid REFERENCES ingestion_runs(id) ON DELETE SET NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  CONSTRAINT ingestion_job_requests_status CHECK (status in ('queued','running','succeeded','failed','cancelled')),
  CONSTRAINT ingestion_job_requests_job CHECK (job in ('aba509','employment','bar','admissions','programs','area-links','verify','coverage'))
);
--> statement-breakpoint
CREATE INDEX ingestion_job_requests_status_idx ON ingestion_job_requests (status, created_at);
--> statement-breakpoint
ALTER TABLE ingestion_job_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Files imported from a configured intake folder. Leads for a reviewer, never published facts.
CREATE TABLE intake_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  sha256 text NOT NULL,
  size_bytes integer NOT NULL,
  content_type text,
  intake_label text NOT NULL,
  status text NOT NULL DEFAULT 'unverified',
  note text,
  issue_report_id uuid REFERENCES issue_reports(id) ON DELETE SET NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intake_documents_status CHECK (status in ('unverified','in_review','used','not_used'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX intake_documents_sha_uq ON intake_documents (sha256);
--> statement-breakpoint
ALTER TABLE intake_documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Outside scholarships, listed only after a reviewer read the provider's own page.
CREATE TABLE external_scholarships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  provider text NOT NULL,
  url text NOT NULL,
  amount_text text,
  eligibility text,
  deadline date,
  deadline_text text,
  evidence_excerpt text,
  retrieved_at timestamptz NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  reviewed_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX external_scholarships_status_idx ON external_scholarships (verification_status);
--> statement-breakpoint
GRANT SELECT ON external_scholarships TO prelaw_app_user;
