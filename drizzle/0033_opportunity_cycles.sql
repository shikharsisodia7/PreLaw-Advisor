-- Experience Finder: cycles, recurring programs, automated expiration and application tracking.
-- Additive only; no earlier migration is edited and no existing value is rewritten.
--
-- 1. legal_opportunities.cycle names the application cycle a deadline belongs to ("Summer 2027").
--    recurrence says whether the program runs every cycle. A recurring program whose current
--    cycle is not verified open is shown as recurring/upcoming, never as accepting.
-- 2. legal_opportunities.expired_at is set by the expiration job when a fixed deadline passes
--    (availability becomes 'closed', review action 'expired'). Nothing is unpublished.
-- 3. Two categories: prelaw_pipeline and court_volunteer.
-- 4. saved_opportunities gains the student's own target date and applied date, and a fuller
--    status vocabulary. The owner-only RLS policy from 0015 covers the new columns.

ALTER TABLE legal_opportunities ADD COLUMN IF NOT EXISTS cycle text;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD COLUMN IF NOT EXISTS recurrence text NOT NULL DEFAULT 'unknown';
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD COLUMN IF NOT EXISTS expired_at timestamptz;
--> statement-breakpoint
ALTER TABLE legal_opportunities DROP CONSTRAINT IF EXISTS legal_opportunities_recurrence;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD CONSTRAINT legal_opportunities_recurrence
  CHECK (recurrence in ('recurring','one_time','unknown'));
--> statement-breakpoint
ALTER TABLE legal_opportunities DROP CONSTRAINT IF EXISTS legal_opportunities_cycle_len;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD CONSTRAINT legal_opportunities_cycle_len
  CHECK (cycle is null or char_length(cycle) between 1 and 60);
--> statement-breakpoint
ALTER TABLE legal_opportunities DROP CONSTRAINT IF EXISTS legal_opportunities_category;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD CONSTRAINT legal_opportunities_category CHECK (category in (
  'law_firm_internship','undergraduate_legal_internship','paralegal','legal_assistant',
  'judicial_internship','court_internship','prosecutor_internship','public_defender_internship',
  'government_internship','congressional_internship','legislative_internship','legal_aid_volunteer',
  'human_rights','civil_rights','public_interest','policy_research','undergraduate_research',
  'law_school_summer_program','attorney_shadowing','mentorship','mock_trial','debate',
  'prelaw_society','legal_technology','compliance_internship','regulatory_affairs',
  'summer_fellowship','prelaw_pipeline','court_volunteer','other'));
--> statement-breakpoint
-- Review-action vocabulary: a superset of 0026's list.
ALTER TABLE opportunity_review_actions DROP CONSTRAINT IF EXISTS opportunity_review_actions_action;
--> statement-breakpoint
ALTER TABLE opportunity_review_actions ADD CONSTRAINT opportunity_review_actions_action CHECK (action in (
  'candidate_created','marked_duplicate','needs_info','rejected','approved','edited','verified',
  'published','unpublished','reverified','marked_closed','reopened','archived','note',
  'report_received','edit_proposed','edit_approved','edit_rejected','expired'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legal_opportunities_expiry_idx
  ON legal_opportunities (deadline)
  WHERE deadline_kind = 'fixed' AND availability <> 'closed';
--> statement-breakpoint
ALTER TABLE saved_opportunities ADD COLUMN IF NOT EXISTS own_deadline date;
--> statement-breakpoint
ALTER TABLE saved_opportunities ADD COLUMN IF NOT EXISTS applied_on date;
--> statement-breakpoint
ALTER TABLE saved_opportunities DROP CONSTRAINT IF EXISTS saved_opportunities_status;
--> statement-breakpoint
ALTER TABLE saved_opportunities ADD CONSTRAINT saved_opportunities_status CHECK (status in (
  'interested','applying','applied','interviewing','offer','accepted','not_selected','not_pursuing'));
