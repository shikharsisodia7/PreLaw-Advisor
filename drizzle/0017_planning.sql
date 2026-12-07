-- Financial planning, bar admission directory and interview preparation (2026-12). Additive only.

-- Private: a student's cost scenarios. Every amount is the student's own assumption (optionally
-- prefilled from a school's published 509 figures, recorded in prefill_source). Nothing here is
-- a quote, an offer or a guarantee.
CREATE TABLE financial_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  name text NOT NULL,
  law_school_id uuid REFERENCES law_schools(id) ON DELETE SET NULL,
  application_id uuid REFERENCES applications(id) ON DELETE SET NULL,
  years smallint NOT NULL DEFAULT 3,
  tuition_annual integer NOT NULL DEFAULT 0,
  fees_annual integer NOT NULL DEFAULT 0,
  housing_annual integer NOT NULL DEFAULT 0,
  food_personal_annual integer NOT NULL DEFAULT 0,
  transportation_annual integer NOT NULL DEFAULT 0,
  books_annual integer NOT NULL DEFAULT 0,
  health_insurance_annual integer NOT NULL DEFAULT 0,
  other_annual integer NOT NULL DEFAULT 0,
  annual_increase_pct numeric(4,2) NOT NULL DEFAULT 0,
  scholarship_annual integer NOT NULL DEFAULT 0,
  scholarship_conditional boolean NOT NULL DEFAULT false,
  scholarship_conditions text,
  grants_annual integer NOT NULL DEFAULT 0,
  savings_total integer NOT NULL DEFAULT 0,
  family_support_annual integer NOT NULL DEFAULT 0,
  work_income_annual integer NOT NULL DEFAULT 0,
  loan_interest_rate_pct numeric(5,3),
  loan_origination_fee_pct numeric(5,3),
  repayment_years smallint NOT NULL DEFAULT 10,
  prefill_source text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT financial_scenarios_years CHECK (years between 1 and 6),
  CONSTRAINT financial_scenarios_repayment CHECK (repayment_years between 1 and 30),
  CONSTRAINT financial_scenarios_money CHECK (
    tuition_annual between 0 and 500000 and fees_annual between 0 and 200000
    and housing_annual between 0 and 200000 and food_personal_annual between 0 and 200000
    and transportation_annual between 0 and 100000 and books_annual between 0 and 50000
    and health_insurance_annual between 0 and 50000 and other_annual between 0 and 200000
    and scholarship_annual between 0 and 500000 and grants_annual between 0 and 500000
    and savings_total between 0 and 5000000 and family_support_annual between 0 and 500000
    and work_income_annual between 0 and 500000),
  CONSTRAINT financial_scenarios_rates CHECK (
    annual_increase_pct between 0 and 20
    and (loan_interest_rate_pct is null or loan_interest_rate_pct between 0 and 25)
    and (loan_origination_fee_pct is null or loan_origination_fee_pct between 0 and 10)),
  CONSTRAINT financial_scenarios_text_len CHECK (
    char_length(name) between 1 and 120
    and (notes is null or char_length(notes) <= 4000)
    and (scholarship_conditions is null or char_length(scholarship_conditions) <= 2000))
);
--> statement-breakpoint
CREATE INDEX financial_scenarios_user_idx ON financial_scenarios (user_id, updated_at);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON financial_scenarios TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE financial_scenarios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY financial_scenarios_owner ON financial_scenarios FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (application_id IS NULL OR EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id)));
--> statement-breakpoint
-- Public: U.S. bar admission jurisdictions. Each row names the official admitting authority and
-- links to it. Requirement fields are filled only when verified from that authority (or NCBE);
-- otherwise they stay null and the page sends the reader to the authority.
CREATE TABLE bar_jurisdictions (
  code text PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL,
  authority_name text,
  authority_url text,
  ube_status text NOT NULL DEFAULT 'not_verified',
  nextgen_status text NOT NULL DEFAULT 'not_verified',
  mpre_required text NOT NULL DEFAULT 'not_verified',
  mpre_minimum_score integer,
  notes text,
  source_url text,
  source_organization text,
  retrieved_on date,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bar_jurisdictions_kind CHECK (kind in ('state','district','territory')),
  CONSTRAINT bar_jurisdictions_ube CHECK (ube_status in ('ube','not_ube','not_verified')),
  CONSTRAINT bar_jurisdictions_nextgen CHECK (nextgen_status in ('adopted','not_adopted','not_verified')),
  CONSTRAINT bar_jurisdictions_mpre CHECK (mpre_required in ('yes','no','not_verified')),
  CONSTRAINT bar_jurisdictions_mpre_score CHECK (mpre_minimum_score is null or mpre_minimum_score between 50 and 150),
  CONSTRAINT bar_jurisdictions_urls CHECK ((authority_url is null or authority_url ~* '^https?://') and (source_url is null or source_url ~* '^https?://'))
);
--> statement-breakpoint
GRANT SELECT ON bar_jurisdictions TO prelaw_app_user;
--> statement-breakpoint
-- Public: original interview-practice questions written for PreLaw Advisor. They are general
-- practice prompts, never presented as questions a particular school asks.
CREATE TABLE interview_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  category text NOT NULL,
  prompt text NOT NULL,
  guidance text,
  sort_order integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT interview_questions_category CHECK (category in ('why_law','why_school','personal_statement','behavioral','ethical','situational','career_goals','questions_to_ask')),
  CONSTRAINT interview_questions_status CHECK (status in ('active','retired'))
);
--> statement-breakpoint
GRANT SELECT ON interview_questions TO prelaw_app_user;
--> statement-breakpoint
CREATE TABLE user_interview_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  question_id uuid REFERENCES interview_questions(id) ON DELETE SET NULL,
  custom_question text,
  application_id uuid REFERENCES applications(id) ON DELETE SET NULL,
  answer text,
  notes text,
  status text NOT NULL DEFAULT 'not_started',
  practice_count integer NOT NULL DEFAULT 0,
  last_practiced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_interview_answers_status CHECK (status in ('not_started','drafting','practiced','confident')),
  CONSTRAINT user_interview_answers_question CHECK (question_id is not null or custom_question is not null),
  CONSTRAINT user_interview_answers_text_len CHECK (
    (answer is null or char_length(answer) <= 6000)
    and (notes is null or char_length(notes) <= 3000)
    and (custom_question is null or char_length(custom_question) <= 500)),
  CONSTRAINT user_interview_answers_count CHECK (practice_count between 0 and 10000)
);
--> statement-breakpoint
CREATE INDEX user_interview_answers_user_idx ON user_interview_answers (user_id, updated_at);
--> statement-breakpoint
CREATE UNIQUE INDEX user_interview_answers_question_uq ON user_interview_answers (user_id, question_id, coalesce(application_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE question_id IS NOT NULL;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON user_interview_answers TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE user_interview_answers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_interview_answers_owner ON user_interview_answers FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (application_id IS NULL OR EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id)));
