-- Access rules for the taxonomy tables. Reference data is read-only for user-scoped sessions;
-- applicant selections are private and owner-only.
GRANT SELECT ON
  program_types, practice_areas, practice_area_aliases, practice_area_relationships,
  practice_area_sources, program_practice_area_links, cip_fields, cip_field_aliases,
  school_coverage_states, school_practice_area_evidence
TO prelaw_app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON applicant_profile_majors, applicant_practice_interests
TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE applicant_profile_majors ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY applicant_profile_majors_owner ON applicant_profile_majors FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());
--> statement-breakpoint
ALTER TABLE applicant_practice_interests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY applicant_practice_interests_owner ON applicant_practice_interests FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());
