-- Directory tuition reflects each school's LATEST reported tuition year. Annual figures from an
-- older year are no longer surfaced when a school now reports per-credit tuition only.
-- School directory view: one row per school with its LATEST VERIFIED figures from each
-- source, each tagged with the year it came from. Only verified rows are used, so values
-- awaiting review never appear in filters or sorting. Derived shares are computed from ABA
-- counts and are labelled as calculations in the UI.
DROP VIEW IF EXISTS school_directory;
--> statement-breakpoint
CREATE VIEW school_directory AS
WITH adm AS (
  SELECT DISTINCT ON (law_school_id)
    law_school_id, report_year, applications, offers, acceptance_rate, first_year_enrollment,
    lsat_25, lsat_50, lsat_75, gpa_25, gpa_50, gpa_75, gre_enrollees
  FROM admissions_statistics
  WHERE cohort = 'all' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
pt AS (
  SELECT DISTINCT ON (law_school_id) law_school_id, report_year, first_year_enrollment AS pt_first_year
  FROM admissions_statistics
  WHERE cohort = 'part_time' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
tuit_latest AS (
  -- The latest academic year for which the school reported any full-time tuition.
  SELECT law_school_id, max(academic_year) AS academic_year
  FROM tuition_costs
  WHERE track = 'full_time' AND verification_status = 'verified'
  GROUP BY law_school_id
),
tuit AS (
  -- Annual tuition only when it belongs to that latest year; a school that switched to
  -- per-credit billing must not show a stale annual figure as current.
  SELECT t.law_school_id, t.tuition AS ft_resident_tuition, t.fees AS ft_resident_fees
  FROM tuition_costs t JOIN tuit_latest l ON l.law_school_id = t.law_school_id AND l.academic_year = t.academic_year
  WHERE t.track = 'full_time' AND t.residency = 'resident' AND t.basis = 'annual' AND t.verification_status = 'verified'
),
tuit_nr AS (
  SELECT t.law_school_id, t.tuition AS ft_nonresident_tuition, t.fees AS ft_nonresident_fees
  FROM tuition_costs t JOIN tuit_latest l ON l.law_school_id = t.law_school_id AND l.academic_year = t.academic_year
  WHERE t.track = 'full_time' AND t.residency = 'nonresident' AND t.basis = 'annual' AND t.verification_status = 'verified'
),
tuit_pc AS (
  SELECT t.law_school_id, t.tuition AS ft_resident_per_credit
  FROM tuition_costs t JOIN tuit_latest l ON l.law_school_id = t.law_school_id AND l.academic_year = t.academic_year
  WHERE t.track = 'full_time' AND t.residency = 'resident' AND t.basis = 'per_credit' AND t.verification_status = 'verified'
),
tuit_pc_nr AS (
  SELECT t.law_school_id, t.tuition AS ft_nonresident_per_credit
  FROM tuition_costs t JOIN tuit_latest l ON l.law_school_id = t.law_school_id AND l.academic_year = t.academic_year
  WHERE t.track = 'full_time' AND t.residency = 'nonresident' AND t.basis = 'per_credit' AND t.verification_status = 'verified'
),
grants AS (
  SELECT DISTINCT ON (law_school_id)
    law_school_id, report_year, receiving_grants_pct, receiving_grants, total_students
  FROM scholarship_statistics
  WHERE cohort = 'all' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
grants_ft AS (
  SELECT DISTINCT ON (law_school_id) law_school_id, report_year, grant_50 AS ft_grant_median
  FROM scholarship_statistics
  WHERE cohort = 'full_time' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
emp AS (
  SELECT DISTINCT ON (r.law_school_id)
    r.law_school_id, r.report_year, r.graduation_year, r.total_graduates,
    (SELECT o.ft_lt FROM employment_outcomes o WHERE o.report_id = r.id AND o.dimension = 'status' AND o.category = 'bar_passage_required') AS bar_req_ft_lt,
    (SELECT o.ft_lt FROM employment_outcomes o WHERE o.report_id = r.id AND o.dimension = 'status' AND o.category = 'jd_advantage') AS jd_adv_ft_lt,
    (SELECT o.total FROM employment_outcomes o WHERE o.report_id = r.id AND o.dimension = 'employer_type' AND o.category = 'public_interest') AS public_interest_total,
    (SELECT o.total FROM employment_outcomes o WHERE o.report_id = r.id AND o.dimension = 'employer_type' AND o.category = 'clerkship_federal') AS federal_clerkships
  FROM employment_reports r
  WHERE r.verification_status = 'verified'
  ORDER BY r.law_school_id, r.report_year DESC
),
bar AS (
  SELECT DISTINCT ON (law_school_id)
    law_school_id, report_year, graduation_year, pass_pct AS first_time_pass_pct, weighted_jurisdiction_pct, difference_pct
  FROM bar_passage_reports
  WHERE kind = 'first_time' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
ult AS (
  SELECT DISTINCT ON (law_school_id)
    law_school_id, report_year, graduation_year, pass_pct AS ultimate_pass_pct
  FROM bar_passage_reports
  WHERE kind = 'ultimate' AND verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
),
basics AS (
  SELECT DISTINCT ON (law_school_id) law_school_id, report_year, application_fee_amount
  FROM aba509_basics
  WHERE verification_status = 'verified'
  ORDER BY law_school_id, report_year DESC
)
SELECT
  s.id, s.slug, s.name, s.city, s.state, s.institution_type, s.accreditation_status, s.directory_status,
  s.offers_part_time, s.offers_full_time, s.offers_distance_jd, s.approval_year, s.website_url, s.search_text,
  adm.report_year AS stats_year, adm.applications, adm.offers, adm.acceptance_rate, adm.first_year_enrollment,
  adm.lsat_25, adm.lsat_50, adm.lsat_75, adm.gpa_25, adm.gpa_50, adm.gpa_75, adm.gre_enrollees,
  pt.pt_first_year, pt.report_year AS pt_year,
  tuit_latest.academic_year AS tuition_year, tuit.ft_resident_tuition, tuit.ft_resident_fees,
  tuit_nr.ft_nonresident_tuition, tuit_nr.ft_nonresident_fees,
  grants.report_year AS grants_year, grants.receiving_grants_pct, grants_ft.ft_grant_median,
  emp.report_year AS employment_year, emp.graduation_year AS employment_class, emp.total_graduates,
  emp.bar_req_ft_lt, emp.jd_adv_ft_lt, emp.public_interest_total, emp.federal_clerkships,
  CASE WHEN emp.total_graduates > 0 AND emp.bar_req_ft_lt IS NOT NULL
       THEN round(100.0 * emp.bar_req_ft_lt / emp.total_graduates, 1) END AS bar_req_ft_lt_pct,
  bar.report_year AS bar_year, bar.graduation_year AS bar_class, bar.first_time_pass_pct, bar.weighted_jurisdiction_pct, bar.difference_pct,
  ult.report_year AS ultimate_year, ult.graduation_year AS ultimate_class, ult.ultimate_pass_pct,
  basics.application_fee_amount AS aba_reported_fee, basics.report_year AS basics_year,
  tuit_pc.ft_resident_per_credit, tuit_pc_nr.ft_nonresident_per_credit
FROM law_schools s
LEFT JOIN adm ON adm.law_school_id = s.id
LEFT JOIN pt ON pt.law_school_id = s.id
LEFT JOIN tuit_latest ON tuit_latest.law_school_id = s.id
LEFT JOIN tuit ON tuit.law_school_id = s.id
LEFT JOIN tuit_pc ON tuit_pc.law_school_id = s.id
LEFT JOIN tuit_pc_nr ON tuit_pc_nr.law_school_id = s.id
LEFT JOIN tuit_nr ON tuit_nr.law_school_id = s.id
LEFT JOIN grants ON grants.law_school_id = s.id
LEFT JOIN grants_ft ON grants_ft.law_school_id = s.id
LEFT JOIN emp ON emp.law_school_id = s.id
LEFT JOIN bar ON bar.law_school_id = s.id
LEFT JOIN ult ON ult.law_school_id = s.id
LEFT JOIN basics ON basics.law_school_id = s.id;
--> statement-breakpoint
GRANT SELECT ON school_directory TO prelaw_app_user;
