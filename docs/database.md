# Database

PostgreSQL 15+ via Drizzle ORM. Schema lives in `src/db/schema/*`, and SQL migrations are in `drizzle/`, applied in order by `npm run db:migrate` (`scripts/db/migrate.ts`, tracked in `drizzle.__drizzle_migrations`).

| Migration                                                 | Contents                                                                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `0000_init.sql`                                           | All tables, enums, indexes, CHECK constraints (LSAT/GPA ranges, non-negative money, ordered counts)                         |
| `0001_rls.sql`                                            | `prelaw_app_user` role, `app_current_user_id()`, grants and row-level-security policies                                     |
| `0002_document_blobs.sql` / `0003_document_blobs_rls.sql` | Document bytes (`bytea`) for the `database` storage driver, plus their RLS. At-rest encryption comes from the Postgres host |
| `0004_directory_view.sql`                                 | `school_directory` view: latest _verified_ figures per source for the directory                                             |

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
