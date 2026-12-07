-- Prelaw Experience Finder (2026-12). Additive only.
--
-- Pipeline: a source (registry) or a person proposes a CANDIDATE -> it is normalized and checked
-- for duplicates -> a reviewer reads the original application page and records eligibility,
-- deadline and provenance -> an administrator publishes it. A machine-discovered candidate is
-- never a verified listing. Published listings are re-verified on a schedule; a failed fetch
-- is recorded as a check result and never closes a listing by itself.
--
-- Every review step is written to opportunity_review_actions, which is append-only (a trigger
-- rejects UPDATE and DELETE).

CREATE TABLE opportunity_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization text NOT NULL,
  name text NOT NULL,
  url text NOT NULL UNIQUE,
  source_type text NOT NULL,
  authority_level smallint NOT NULL,
  automated_access text NOT NULL DEFAULT 'unknown',
  terms_note text,
  verification_frequency_days integer NOT NULL DEFAULT 30,
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_failure_reason text,
  consecutive_failures integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT opportunity_sources_type CHECK (source_type in ('employer_page','court','government','legislature','university','nonprofit','bar_association','aggregator','other')),
  -- 1 = the organization's own official program page ... 8 = clearly labeled secondary source.
  CONSTRAINT opportunity_sources_authority CHECK (authority_level between 1 and 8),
  CONSTRAINT opportunity_sources_access CHECK (automated_access in ('allowed','disallowed','unknown')),
  CONSTRAINT opportunity_sources_url CHECK (url ~* '^https?://'),
  CONSTRAINT opportunity_sources_frequency CHECK (verification_frequency_days between 1 and 365)
);
--> statement-breakpoint
CREATE TABLE legal_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  organization text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  employer_type text NOT NULL,
  city text,
  state text,
  country text NOT NULL DEFAULT 'US',
  work_mode text NOT NULL DEFAULT 'unknown',
  compensation text NOT NULL DEFAULT 'not_published',
  compensation_text text,
  terms text[] NOT NULL DEFAULT '{}'::text[],
  commitment text NOT NULL DEFAULT 'unknown',
  eligibility_text text,
  class_years text[] NOT NULL DEFAULT '{}'::text[],
  undergrad_eligible text NOT NULL DEFAULT 'unclear',
  major_requirements text,
  experience_requirements text,
  deadline date,
  deadline_kind text NOT NULL DEFAULT 'not_published',
  deadline_text text,
  application_url text,
  source_url text NOT NULL,
  source_id uuid REFERENCES opportunity_sources(id) ON DELETE SET NULL,
  source_authority smallint NOT NULL,
  evidence_excerpt text,
  retrieved_at timestamptz NOT NULL,
  last_verified_at timestamptz,
  verified_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  availability text NOT NULL DEFAULT 'unknown',
  verification_status verification_status NOT NULL DEFAULT 'pending_review',
  publication_status text NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  published_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL,
  consecutive_check_failures integer NOT NULL DEFAULT 0,
  next_check_due date,
  created_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legal_opportunities_category CHECK (category in (
    'law_firm_internship','undergraduate_legal_internship','paralegal','legal_assistant',
    'judicial_internship','court_internship','prosecutor_internship','public_defender_internship',
    'government_internship','congressional_internship','legislative_internship','legal_aid_volunteer',
    'human_rights','civil_rights','public_interest','policy_research','undergraduate_research',
    'law_school_summer_program','attorney_shadowing','mentorship','mock_trial','debate',
    'prelaw_society','legal_technology','compliance_internship','regulatory_affairs',
    'summer_fellowship','other')),
  CONSTRAINT legal_opportunities_employer CHECK (employer_type in ('law_firm','court','government','prosecutor','public_defender','legislature','nonprofit','legal_aid','university','law_school','corporation','bar_association','other')),
  CONSTRAINT legal_opportunities_mode CHECK (work_mode in ('in_person','remote','hybrid','unknown')),
  CONSTRAINT legal_opportunities_comp CHECK (compensation in ('paid','unpaid','stipend','academic_credit','varies','not_published')),
  CONSTRAINT legal_opportunities_commitment CHECK (commitment in ('full_time','part_time','varies','unknown')),
  CONSTRAINT legal_opportunities_undergrad CHECK (undergrad_eligible in ('yes','no','unclear')),
  CONSTRAINT legal_opportunities_deadline_kind CHECK (deadline_kind in ('fixed','rolling','not_published')),
  CONSTRAINT legal_opportunities_deadline_fixed CHECK (deadline_kind <> 'fixed' or deadline is not null),
  CONSTRAINT legal_opportunities_availability CHECK (availability in ('accepting','upcoming','closed','unknown')),
  CONSTRAINT legal_opportunities_publication CHECK (publication_status in ('draft','in_review','published','unpublished','rejected','archived')),
  CONSTRAINT legal_opportunities_authority CHECK (source_authority between 1 and 8),
  CONSTRAINT legal_opportunities_urls CHECK (source_url ~* '^https?://' and (application_url is null or application_url ~* '^https?://')),
  -- "Accepting applications" is a claim that someone checked; it needs a verification date.
  CONSTRAINT legal_opportunities_accepting_verified CHECK (availability <> 'accepting' or last_verified_at is not null),
  -- Only verified listings can be public.
  CONSTRAINT legal_opportunities_published_verified CHECK (
    publication_status <> 'published'
    or (verification_status = 'verified' and last_verified_at is not null and published_at is not null)),
  CONSTRAINT legal_opportunities_text_len CHECK (char_length(description) between 1 and 6000)
);
--> statement-breakpoint
CREATE INDEX legal_opportunities_public_idx ON legal_opportunities (publication_status, category, state);
--> statement-breakpoint
CREATE INDEX legal_opportunities_dedupe_idx ON legal_opportunities (dedupe_key);
--> statement-breakpoint
CREATE INDEX legal_opportunities_check_idx ON legal_opportunities (next_check_due) WHERE publication_status = 'published';
--> statement-breakpoint
CREATE INDEX legal_opportunities_search_idx ON legal_opportunities
  USING gin (to_tsvector('english', title || ' ' || organization || ' ' || description));
--> statement-breakpoint
CREATE TABLE legal_opportunity_practice_areas (
  opportunity_id uuid NOT NULL REFERENCES legal_opportunities(id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  PRIMARY KEY (opportunity_id, practice_area_id)
);
--> statement-breakpoint
CREATE TABLE opportunity_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origin text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  source_id uuid REFERENCES opportunity_sources(id) ON DELETE SET NULL,
  organization text,
  title text,
  url text NOT NULL,
  proposed jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key text,
  duplicate_of_opportunity_id uuid REFERENCES legal_opportunities(id) ON DELETE SET NULL,
  duplicate_of_candidate_id uuid REFERENCES opportunity_candidates(id) ON DELETE SET NULL,
  opportunity_id uuid REFERENCES legal_opportunities(id) ON DELETE SET NULL,
  fetch_status text,
  http_status integer,
  checked_at timestamptz,
  evidence_excerpt text,
  submitted_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  reviewer_id text REFERENCES auth_user(id) ON DELETE SET NULL,
  reviewer_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT opportunity_candidates_origin CHECK (origin in ('discovery','student_suggestion','admin_entry','reverification')),
  CONSTRAINT opportunity_candidates_status CHECK (status in ('new','in_review','needs_info','approved','rejected','duplicate')),
  CONSTRAINT opportunity_candidates_fetch CHECK (fetch_status is null or fetch_status in ('ok','not_found','blocked_robots','blocked','error','skipped')),
  CONSTRAINT opportunity_candidates_url CHECK (url ~* '^https?://')
);
--> statement-breakpoint
CREATE INDEX opportunity_candidates_status_idx ON opportunity_candidates (status, created_at);
--> statement-breakpoint
CREATE INDEX opportunity_candidates_dedupe_idx ON opportunity_candidates (dedupe_key);
--> statement-breakpoint
CREATE TABLE opportunity_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES legal_opportunities(id) ON DELETE CASCADE,
  checked_at timestamptz NOT NULL DEFAULT now(),
  method text NOT NULL,
  http_status integer,
  result text NOT NULL,
  note text,
  actor_id text REFERENCES auth_user(id) ON DELETE SET NULL,
  CONSTRAINT opportunity_verifications_method CHECK (method in ('automated_fetch','manual')),
  CONSTRAINT opportunity_verifications_result CHECK (result in ('confirmed','changed','closed','not_found','fetch_failed','blocked'))
);
--> statement-breakpoint
CREATE INDEX opportunity_verifications_idx ON opportunity_verifications (opportunity_id, checked_at);
--> statement-breakpoint
CREATE TABLE opportunity_review_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid REFERENCES legal_opportunities(id) ON DELETE SET NULL,
  candidate_id uuid REFERENCES opportunity_candidates(id) ON DELETE SET NULL,
  actor_id text REFERENCES auth_user(id) ON DELETE SET NULL,
  action text NOT NULL,
  from_status text,
  to_status text,
  note text,
  diff jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT opportunity_review_actions_action CHECK (action in ('candidate_created','marked_duplicate','needs_info','rejected','approved','edited','verified','published','unpublished','reverified','marked_closed','reopened','archived','note','report_received'))
);
--> statement-breakpoint
CREATE INDEX opportunity_review_actions_opp_idx ON opportunity_review_actions (opportunity_id, created_at);
--> statement-breakpoint
CREATE INDEX opportunity_review_actions_cand_idx ON opportunity_review_actions (candidate_id, created_at);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION opportunity_review_actions_append_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  -- ON DELETE SET NULL from a parent arrives as an UPDATE that only clears a reference.
  IF TG_OP = 'UPDATE'
     AND NEW.id = OLD.id AND NEW.action = OLD.action AND NEW.created_at = OLD.created_at
     AND NEW.note IS NOT DISTINCT FROM OLD.note AND NEW.diff = OLD.diff
     AND NEW.actor_id IS NOT DISTINCT FROM OLD.actor_id
     AND (NEW.opportunity_id IS NULL OR NEW.opportunity_id = OLD.opportunity_id)
     AND (NEW.candidate_id IS NULL OR NEW.candidate_id = OLD.candidate_id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'opportunity_review_actions is append-only';
END
$$;
--> statement-breakpoint
CREATE TRIGGER opportunity_review_actions_no_change
  BEFORE UPDATE OR DELETE ON opportunity_review_actions
  FOR EACH ROW EXECUTE FUNCTION opportunity_review_actions_append_only();
--> statement-breakpoint
-- Private: a student's saved opportunities.
CREATE TABLE saved_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES legal_opportunities(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'interested',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_opportunities_status CHECK (status in ('interested','applying','applied','not_pursuing')),
  CONSTRAINT saved_opportunities_notes_len CHECK (notes is null or char_length(notes) <= 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX saved_opportunities_uq ON saved_opportunities (user_id, opportunity_id);
--> statement-breakpoint
-- Student error reports reuse the issue queue.
ALTER TABLE issue_reports ADD COLUMN IF NOT EXISTS opportunity_id uuid REFERENCES legal_opportunities(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE issue_reports DROP CONSTRAINT IF EXISTS issue_reports_category;
--> statement-breakpoint
ALTER TABLE issue_reports ADD CONSTRAINT issue_reports_category CHECK (category in ('incorrect_statistic','outdated_deadline','missing_specialization','incorrect_program','broken_source_link','website_bug','opportunity_closed','opportunity_incorrect','other'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS issue_reports_opportunity_idx ON issue_reports (opportunity_id);
--> statement-breakpoint
-- Public reads see published listings only; the pipeline tables are owner-role only.
GRANT SELECT ON legal_opportunities, legal_opportunity_practice_areas TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE legal_opportunities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY legal_opportunities_public ON legal_opportunities FOR SELECT TO prelaw_app_user
  USING (publication_status = 'published');
--> statement-breakpoint
ALTER TABLE opportunity_sources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE opportunity_candidates ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE opportunity_verifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE opportunity_review_actions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_opportunities TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE saved_opportunities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY saved_opportunities_owner ON saved_opportunities FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM legal_opportunities o WHERE o.id = opportunity_id));
