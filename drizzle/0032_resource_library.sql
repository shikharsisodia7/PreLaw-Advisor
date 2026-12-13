-- Resource Library (2026-12). Additive: a public catalog of links to official pre-law resources,
-- an append-only history of link checks, and private bookmarks. Nothing existing is changed;
-- advising_resources (advisor-published resources, 0016) is untouched.
--
-- library_resources: public reference data loaded from the versioned seed in
-- src/lib/resources/seed.ts by `npm run data:resources`. Descriptions are written for PreLaw
-- Advisor, never copied from the linked page. A resource is never deleted: an administrator
-- retires it (status, when, by whom, why) and the row stays, so bookmarks and history survive.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'resources';
--> statement-breakpoint
CREATE TABLE library_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  title text NOT NULL,
  organization text NOT NULL,
  organization_type text NOT NULL,
  description text NOT NULL,
  categories text[] NOT NULL,
  audience text NOT NULL,
  resource_type text NOT NULL,
  source_url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  -- Verification: who checked the page against the description, when, and what they saw.
  verification_status text NOT NULL,
  last_verified_on date,
  verification_note text,
  -- Latest automated link check (history in library_resource_checks).
  link_status text NOT NULL DEFAULT 'not_checked',
  link_checked_at timestamptz,
  link_check_note text,
  -- Lifecycle. Retired rows stay; the public library shows active rows only.
  status text NOT NULL DEFAULT 'active',
  retired_at timestamptz,
  retired_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  retired_reason text,
  seed_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT library_resources_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 120),
  CONSTRAINT library_resources_text_len CHECK (
    char_length(title) between 1 and 200
    and char_length(organization) between 1 and 200
    and char_length(description) between 1 and 1000
    and (verification_note is null or char_length(verification_note) <= 2000)
    and (link_check_note is null or char_length(link_check_note) <= 500)
    and (retired_reason is null or char_length(retired_reason) <= 1000)),
  CONSTRAINT library_resources_url CHECK (source_url ~* '^https://'),
  CONSTRAINT library_resources_categories CHECK (
    cardinality(categories) between 1 and 6
    and categories <@ ARRAY['law_school_admissions','lsat','gre','lsac_cas','personal_statements',
      'supplemental_essays','recommendations','resumes','interviews','character_fitness',
      'fee_waivers','scholarships','financial_aid','legal_experience','undergraduate_preparation',
      'legal_careers','bar_admission','international','transfer_admissions','prelaw_advising']::text[]),
  CONSTRAINT library_resources_audience CHECK (audience in ('students','advisors','both')),
  CONSTRAINT library_resources_resource_type CHECK (resource_type in
    ('official_guide','official_tool','government_source','data_disclosure','rules_and_standards',
     'directory','professional_organization','advisor_association','nonprofit_program','university_guide')),
  CONSTRAINT library_resources_org_type CHECK (organization_type in
    ('testing_and_application','accreditor','bar_admission_authority','federal_government','court',
     'nonprofit','professional_association','advisor_association','university')),
  CONSTRAINT library_resources_verification CHECK (verification_status in ('verified','not_machine_verified')),
  CONSTRAINT library_resources_verified_date CHECK (verification_status <> 'verified' or last_verified_on is not null),
  CONSTRAINT library_resources_link_status CHECK (link_status in
    ('not_checked','ok','moved','broken','blocked','unreachable')),
  CONSTRAINT library_resources_status CHECK (status in ('active','retired')),
  CONSTRAINT library_resources_retired CHECK (
    (status = 'retired' and retired_at is not null) or (status = 'active' and retired_at is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX library_resources_slug_uq ON library_resources (slug);
--> statement-breakpoint
CREATE INDEX library_resources_status_idx ON library_resources (status, sort_order);
--> statement-breakpoint
CREATE INDEX library_resources_categories_idx ON library_resources USING gin (categories);
--> statement-breakpoint
-- Every automated or manual link check, appended. Never updated or deleted.
CREATE TABLE library_resource_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES library_resources(id) ON DELETE CASCADE,
  run_id uuid REFERENCES ingestion_runs(id) ON DELETE SET NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  url text NOT NULL,
  link_status text NOT NULL,
  http_status integer,
  final_url text,
  page_title text,
  message text,
  CONSTRAINT library_resource_checks_status CHECK (link_status in
    ('ok','moved','broken','blocked','unreachable')),
  CONSTRAINT library_resource_checks_len CHECK (
    (page_title is null or char_length(page_title) <= 300)
    and (message is null or char_length(message) <= 500)
    and (final_url is null or char_length(final_url) <= 2000))
);
--> statement-breakpoint
CREATE INDEX library_resource_checks_resource_idx ON library_resource_checks (resource_id, checked_at DESC);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION library_resource_checks_append_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  -- Deleting the parent resource cascades; resources are never deleted by the app.
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM library_resources r WHERE r.id = OLD.resource_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'library_resource_checks is append-only';
END
$$;
--> statement-breakpoint
CREATE TRIGGER library_resource_checks_no_change
  BEFORE UPDATE OR DELETE ON library_resource_checks
  FOR EACH ROW EXECUTE FUNCTION library_resource_checks_append_only();
--> statement-breakpoint
-- Private: a student's bookmarks. Owner-only under RLS; a bookmark may point only at an
-- existing resource. Not an advisor sharing category.
CREATE TABLE saved_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES library_resources(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_resources_note_len CHECK (note is null or char_length(note) <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX saved_resources_uq ON saved_resources (user_id, resource_id);
--> statement-breakpoint
-- The catalog is public reference data (read-only for user-scoped sessions). Check history is
-- for administrators only: RLS on with no app-role policy and no grant.
GRANT SELECT ON library_resources TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE library_resource_checks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_resources TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE saved_resources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY saved_resources_owner ON saved_resources FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM library_resources r WHERE r.id = resource_id));
