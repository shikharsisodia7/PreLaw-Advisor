-- Scholarship Finder (2026-12). Extends the pilot `external_scholarships` table (0012, no rows)
-- into a reviewed catalog of outside scholarships, adds its evidence history and a private
-- saved-scholarship tracker. Additive only. The provider page a reviewer read stays in the
-- existing `url` column (the app calls it `sourceUrl`): renaming it would break the release that
-- is live while migrations are applied, because that release reads `url`.
--
-- Visibility: only `verification_status = 'verified'` rows are public (RLS for the app role; the
-- loaders also filter explicitly because they use the owner connection). Availability is
-- derived from dates at read time, so an expired deadline is never shown as open; the expiry job
-- only records that a cycle ended and asks a reviewer to read the next one. Nothing is deleted:
-- a discontinued scholarship is marked, and every change by the loader is kept as a revision.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'scholarships';
--> statement-breakpoint
ALTER TABLE external_scholarships
  ADD COLUMN sponsor_type text NOT NULL DEFAULT 'other',
  ADD COLUMN application_url text,
  ADD COLUMN amount_min_usd integer,
  ADD COLUMN amount_max_usd integer,
  ADD COLUMN academic_requirements text,
  ADD COLUMN geography_scope text NOT NULL DEFAULT 'national',
  ADD COLUMN geography_states text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN geography_note text,
  ADD COLUMN audience_stages text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN renewable boolean,
  ADD COLUMN opens_on date,
  ADD COLUMN opens_text text,
  ADD COLUMN deadline_kind text NOT NULL DEFAULT 'not_published',
  ADD COLUMN deadline_cycle text,
  ADD COLUMN recurrence text,
  ADD COLUMN availability text NOT NULL DEFAULT 'unknown',
  ADD COLUMN evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN fetch_method text,
  ADD COLUMN last_verified_at timestamptz,
  ADD COLUMN review_note text,
  ADD COLUMN expired_on date,
  ADD COLUMN page_text_hash text,
  ADD COLUMN last_auto_check_at timestamptz,
  ADD COLUMN last_auto_check_result text,
  ADD COLUMN consecutive_check_failures integer NOT NULL DEFAULT 0,
  ADD COLUMN needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN needs_review_reason text;
--> statement-breakpoint
ALTER TABLE external_scholarships
  ADD CONSTRAINT external_scholarships_sponsor_type CHECK (sponsor_type in
    ('national_bar','state_bar','local_bar','bar_foundation','affinity_bar','professional_org',
     'public_interest','government','foundation','other')),
  ADD CONSTRAINT external_scholarships_urls CHECK (
    url ~ '^https?://' and (application_url is null or application_url ~ '^https?://')),
  ADD CONSTRAINT external_scholarships_amounts CHECK (
    (amount_min_usd is null or amount_min_usd >= 0)
    and (amount_max_usd is null or amount_max_usd >= 0)
    and (amount_min_usd is null or amount_max_usd is null or amount_min_usd <= amount_max_usd)),
  ADD CONSTRAINT external_scholarships_geography CHECK (
    geography_scope in ('national','state','regional','local')
    and array_to_string(geography_states, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'
    and (geography_scope <> 'national' or cardinality(geography_states) = 0)),
  ADD CONSTRAINT external_scholarships_stages CHECK (
    audience_stages <@ ARRAY['prelaw','incoming_1l','1l','2l','3l','bar_applicant']::text[]),
  ADD CONSTRAINT external_scholarships_deadline_kind CHECK (
    deadline_kind in ('fixed','rolling','text_only','not_published')
    and (deadline_kind <> 'fixed' or deadline is not null)),
  ADD CONSTRAINT external_scholarships_recurrence CHECK (
    recurrence is null or recurrence in ('annual','one_time','irregular')),
  ADD CONSTRAINT external_scholarships_availability CHECK (
    availability in ('accepting','upcoming','closed','discontinued','unknown')),
  ADD CONSTRAINT external_scholarships_fetch_method CHECK (
    fetch_method is null or fetch_method in ('crawler','webfetch','manual')),
  ADD CONSTRAINT external_scholarships_auto_check CHECK (
    last_auto_check_result is null or last_auto_check_result in
      ('confirmed','changed','not_found','blocked','fetch_failed')),
  ADD CONSTRAINT external_scholarships_verified_reviewed CHECK (
    verification_status <> 'verified' or (reviewed_by is not null and last_verified_at is not null)),
  ADD CONSTRAINT external_scholarships_text_len CHECK (
    char_length(name) between 1 and 300 and char_length(provider) between 1 and 300
    and (eligibility is null or char_length(eligibility) <= 4000)
    and (academic_requirements is null or char_length(academic_requirements) <= 2000)
    and (evidence_excerpt is null or char_length(evidence_excerpt) <= 8000));
--> statement-breakpoint
CREATE INDEX external_scholarships_deadline_idx ON external_scholarships (verification_status, deadline);
--> statement-breakpoint
CREATE INDEX external_scholarships_states_idx ON external_scholarships USING gin (geography_states);
--> statement-breakpoint
CREATE INDEX external_scholarships_stages_idx ON external_scholarships USING gin (audience_stages);
--> statement-breakpoint
ALTER TABLE external_scholarships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY external_scholarships_public ON external_scholarships FOR SELECT TO prelaw_app_user
  USING (verification_status = 'verified');
--> statement-breakpoint
-- Areas of law a scholarship is clearly for (from the provider's own wording). Public when the
-- scholarship is.
CREATE TABLE external_scholarship_practice_areas (
  scholarship_id uuid NOT NULL REFERENCES external_scholarships(id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  PRIMARY KEY (scholarship_id, practice_area_id)
);
--> statement-breakpoint
CREATE INDEX external_scholarship_practice_areas_area_idx
  ON external_scholarship_practice_areas (practice_area_id);
--> statement-breakpoint
GRANT SELECT ON external_scholarship_practice_areas TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE external_scholarship_practice_areas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY external_scholarship_practice_areas_public ON external_scholarship_practice_areas
  FOR SELECT TO prelaw_app_user
  USING (EXISTS (SELECT 1 FROM external_scholarships s WHERE s.id = scholarship_id));
--> statement-breakpoint
-- Every change the loader or a reviewer makes to a scholarship keeps the previous values.
-- Reviewer-only: RLS on, no app-role policy or grant.
CREATE TABLE external_scholarship_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES external_scholarships(id) ON DELETE CASCADE,
  origin text NOT NULL,
  previous jsonb NOT NULL,
  diff jsonb NOT NULL,
  actor text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_scholarship_revisions_origin CHECK (origin in ('seed','admin','expiry'))
);
--> statement-breakpoint
CREATE INDEX external_scholarship_revisions_idx
  ON external_scholarship_revisions (scholarship_id, created_at);
--> statement-breakpoint
ALTER TABLE external_scholarship_revisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Automated re-checks, expiry events and manual checks. A failed fetch never changes
-- verification or availability; it is recorded here and on the scholarship's counters.
CREATE TABLE external_scholarship_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES external_scholarships(id) ON DELETE CASCADE,
  checked_at timestamptz NOT NULL DEFAULT now(),
  method text NOT NULL,
  result text NOT NULL,
  http_status integer,
  final_url text,
  missing_evidence text[] NOT NULL DEFAULT '{}'::text[],
  note text,
  actor text,
  CONSTRAINT external_scholarship_checks_method CHECK (method in ('automated_fetch','expiry_job','manual')),
  CONSTRAINT external_scholarship_checks_result CHECK (result in
    ('confirmed','changed','not_found','blocked','fetch_failed','expired','withdrawn','discontinued','restored'))
);
--> statement-breakpoint
CREATE INDEX external_scholarship_checks_idx
  ON external_scholarship_checks (scholarship_id, checked_at);
--> statement-breakpoint
ALTER TABLE external_scholarship_checks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A student's saved scholarships and application tracking. Private: owner-only RLS, and the
-- WITH CHECK requires a scholarship the student can see (verified), so a withdrawn listing can
-- be removed but no longer edited.
CREATE TABLE saved_scholarships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  scholarship_id uuid NOT NULL REFERENCES external_scholarships(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'interested',
  notes text,
  my_deadline date,
  award_amount_usd integer,
  award_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_scholarships_status CHECK (status in
    ('interested','preparing','submitted','awarded','not_awarded')),
  CONSTRAINT saved_scholarships_text_len CHECK (
    (notes is null or char_length(notes) <= 2000)
    and (award_note is null or char_length(award_note) <= 500)),
  CONSTRAINT saved_scholarships_award CHECK (
    (award_amount_usd is null or (award_amount_usd >= 0 and award_amount_usd <= 1000000))
    and (award_amount_usd is null or status = 'awarded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX saved_scholarships_uq ON saved_scholarships (user_id, scholarship_id);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_scholarships TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE saved_scholarships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY saved_scholarships_owner ON saved_scholarships FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM external_scholarships s WHERE s.id = scholarship_id));
