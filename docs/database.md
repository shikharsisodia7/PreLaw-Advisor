# Database

PostgreSQL 15+ via Drizzle ORM. Schema lives in `src/db/schema/*`, and SQL migrations are in `drizzle/`, applied in order by `npm run db:migrate` (`scripts/db/migrate.ts`, tracked in `drizzle.__drizzle_migrations`).

| Migration                                                 | Contents                                                                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `0000_init.sql`                                           | All tables, enums, indexes, CHECK constraints (LSAT/GPA ranges, non-negative money, ordered counts)                         |
| `0001_rls.sql`                                            | `prelaw_app_user` role, `app_current_user_id()`, grants and row-level-security policies                                     |
| `0002_document_blobs.sql` / `0003_document_blobs_rls.sql` | Document bytes (`bytea`) for the `database` storage driver, plus their RLS. At-rest encryption comes from the Postgres host |
| `0004_directory_view.sql`                                 | `school_directory` view: latest _verified_ figures per source for the directory                                             |

| `0005_directory_tuition_latest.sql` | Directory view uses the latest tuition year per school |
| `0006_taxonomy.sql` | Areas of law, program types, CIP fields, program evidence columns, coverage states, applicant majors and interests, the `school_practice_area_evidence` view. Migrates legacy profile values |
| `0007_taxonomy_rls.sql` | Grants and RLS policies for the new tables |
| `0008`-`0011` | World law schools (Wikidata), search indexes, dissolved world schools, State Bar of California classification |
| `0012_pilot_readiness.sql` | Additive: `enrollment_demographics`, faculty gender/people-of-color columns, `issue_reports`, `ingestion_job_requests`, `intake_documents`, `external_scholarships`. Issue, job and intake tables have RLS enabled with no policy, so user-scoped sessions cannot read them |

The migrator runs all pending migrations in one transaction, and Postgres cannot use a new enum value in the transaction that adds it. `programs.kind` is therefore `text` with a foreign key to `program_types(key)`, not an enum.

## Taxonomy tables

- **Areas of law (public):** `practice_areas` (self-referencing `parent_id`), `practice_area_aliases` (normalized form unique across the catalog), `practice_area_relationships` (stored once, `area_id < related_area_id`), `practice_area_sources`.
- **Programs (public):** `program_types`, and `programs` with `degree_pairing`, `source_url`, `evidence_excerpt`, `status` (`active` or `removed`), `first_seen_at`, `last_seen_at`, `removed_at`.
- **Evidence (public):** `program_practice_area_links`. The view `school_practice_area_evidence` returns only verified links to verified, active programs. It is the only path from a school to an area of law.
- **Majors (public):** `cip_fields` (levels 2, 4, 6), `cip_field_aliases`.
- **Coverage (public):** `school_coverage_states`.
- **Applicant selections (private, RLS):** `applicant_profile_majors`, `applicant_practice_interests`. `applicant_profiles` gains `career_settings` and `format_preferences`. The older `undergraduate_major`, `career_interests` and `ft_pt_preference` columns are kept in step and not dropped.

## Table groups

- **Auth:** `auth_user`, `auth_session`, `auth_account`, `auth_verification` (Better Auth) and `user_roles` (`admin`).
- **Provenance:** `data_sources`, `source_snapshots` (raw bytes + SHA-256), `ingestion_runs`, `ingestion_errors`, `candidate_changes`, `record_revisions`, `verification_records`, `manual_overrides`, `crawl_targets`, `admin_audit_log`, `rate_limits`.
- **Schools (public facts):** `law_schools`, `law_school_aliases`, `accreditation_records`, `aba509_basics`, `admissions_statistics`, `enrollment_statistics`, `scholarship_statistics`, `conditional_scholarship_statistics`, `tuition_costs`, `cost_of_attendance_components`, `attrition_statistics`, `transfer_statistics`, `faculty_statistics`, `curricular_statistics`, `employment_reports`, `employment_outcomes`, `bar_passage_reports`, `bar_passage_outcomes`, `programs`.
- **Admissions:** `admissions_cycles`, `admissions_requirements`, `application_deadlines`, `essay_prompts`, `test_policies`, `recommendation_requirements`.
- **Workspace (private, RLS):** `applicant_profiles`, `applicant_test_scores`, `saved_schools` + `saved_school_status_history`, `applications` + `application_status_history`, `application_checklist_items`, `user_essays`, `essay_versions`, `essay_school_links`, `recommenders`, `recommendation_tracking`, `user_documents`, `user_document_blobs`, `user_deadlines`, `admissions_decisions`, `user_scholarship_offers`, `user_notes`.

Every fact table carries the provenance columns from `provenanceColumns()` and is unique per (school, report year[, category]), so each year is its own row.

## Row-level security

User requests run through `withUserScope(userId, fn)` (`src/lib/db/user-scope.ts`):

```sql
BEGIN;
SELECT set_config('app.user_id', $1, true);
SET LOCAL ROLE prelaw_app_user;
-- queries…
COMMIT;
```

- Parent tables allow `user_id = app_current_user_id()`.
- Child tables (essay versions, school links, recommendation tracking, status history) are also checked with `WITH CHECK EXISTS (…)` against a parent owned by the same user. A user cannot attach their row to someone else's parent.
- Public reference tables are `SELECT`-only for `prelaw_app_user`.
- The table-owner role (ingestion, admin) is not subject to RLS. RLS is enabled but not `FORCE`d.

Integration tests (`tests/integration/rls.test.ts`) prove cross-user reads and writes return nothing or are rejected.

## Hosted Postgres notes

- **Neon / Supabase / RDS:** the migration creates a `NOLOGIN` role and grants it to the migrating user. That user needs `CREATEROLE` (the default owner role on Neon and Supabase has it).
- **Serverless:** `DATABASE_POOL_MAX` defaults to 3 on Vercel. Use the provider's pooled connection string.
