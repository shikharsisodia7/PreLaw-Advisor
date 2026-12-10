-- Activities and experience tracker (2026-12). Additive: one new owner-only table.
-- Student-entered only; not an advisor sharing category, so nothing here is ever shared.
CREATE TABLE applicant_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  category text NOT NULL,
  title text NOT NULL,
  organization text,
  location text,
  description text,
  start_date date,
  end_date date,
  is_current boolean NOT NULL DEFAULT false,
  hours_per_week numeric(5,1),
  weeks_per_year integer,
  include_on_resume boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT applicant_activities_category CHECK (category in
    ('legal_internship','employment','research','leadership','volunteer','extracurricular','honor','other')),
  CONSTRAINT applicant_activities_text_len CHECK (
    char_length(title) between 1 and 200
    and (organization is null or char_length(organization) <= 200)
    and (location is null or char_length(location) <= 200)
    and (description is null or char_length(description) <= 2000)),
  CONSTRAINT applicant_activities_dates CHECK (
    end_date is null or start_date is null or end_date >= start_date),
  CONSTRAINT applicant_activities_rates CHECK (
    (hours_per_week is null or (hours_per_week >= 0 and hours_per_week <= 168))
    and (weeks_per_year is null or weeks_per_year between 0 and 52))
);
--> statement-breakpoint
CREATE INDEX applicant_activities_user_idx ON applicant_activities (user_id, sort_order);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON applicant_activities TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE applicant_activities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY applicant_activities_owner ON applicant_activities FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());
