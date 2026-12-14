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

| `0013_lsat_center.sql` | `applicant_test_scores` gains attempt kind (official/practice/diagnostic/simulated), format, status and MPRE score; `lsat_section_results`, `lsat_targets`, `lsat_study_plans`, `lsat_study_sessions`, `lsat_journal_entries` (all private, RLS) |
| `0014_legal_careers.sql` | Public `legal_careers`, `legal_career_practice_areas`, `legal_career_relationships`, `legal_career_sources`, `legal_career_labor_statistics`; new ingestion job names |
| `0015_opportunities.sql` | `opportunity_sources` (registry), `legal_opportunities` (public SELECT of published rows only; publishing requires verification), candidates, verifications, an append-only `opportunity_review_actions` log, private `saved_opportunities`; `issue_reports.opportunity_id` |
| `0016_advising.sql` | Advisor profiles, relationships, per-scope `advisor_sharing_grants` with a trigger-written `advisor_sharing_events` log, appointments, notes, events, resources; SELECT-only `*_advisor_share` policies on student tables that require an active relationship AND a matching grant |
| `0017_planning.sql` | Private `financial_scenarios`, `user_interview_answers`; public `bar_jurisdictions`, `interview_questions` |
| `0018_advising_reports.sql` | `app_institution_report()` (counts below 5 return NULL), event capacity trigger, relationship transition trigger; only admins set an advisor's institution |
| `0019_data_source_registry.sql` | `data_sources` gains source type, authority level 1–8, data categories, retrieval method, automated-access status, terms note and verification frequency |
| `0020_application_lifecycle.sql` | `application_status` gains `ready_to_submit`, `interview_completed`, `deferred` |
| `0021_lsat_session_policy.sql` | Replaces the 0013 `lsat_study_sessions` policy, whose self-referencing check failed with infinite recursion |
| `0022_bar_targets.sql` | `applicant_profiles.bar_target_jurisdictions` (NCBE codes, at most 12) for saved bar planning targets |
| `0023_event_attendance.sql` | Hosts mark attendance for connected registrants after a published event starts; a guard trigger stops students marking themselves attended (closes a gap in the 0016 self policy) |
| `0024_advising_invitations.sql` | `advising_invitations` (advisor-initiated invitations by email). Advisors have no table access and use SECURITY DEFINER functions that never reveal whether an account uses an address (a decline reads as waiting); the student reads only invitations to their own account email via `app_current_user_email()`; a guard trigger enforces transitions; at most 50 open per advisor, 30-day expiry |
| `0025_appointment_time_zone.sql` | `advising_appointments.time_zone` (nullable, CHECK against the listed IANA zones): the student's zone on request, the advisor's on confirm; older rows fall back to the site default |
| `0026_opportunity_policies.sql` | Experience Finder policies: `opportunity_listing_revisions` (a reviewer's edit to a published listing waits for an admin; one pending per listing; owner-only, RLS on, no app-role grant), review actions `edit_proposed`/`edit_approved`/`edit_rejected`, and `legal_opportunities.last_auto_check_at`/`last_auto_check_result` (latest automated fetch, backfilled; never a verification) |
| `0027_invitation_token.sql` | Advisor invitations need a one-time link token: `advising_invitations.token_hash` (SHA-256 hex only; the token is never stored). The student sees, accepts or declines only through functions that hash the presented token and also require a pending, unexpired invitation addressed to their account email; the app role loses all access to the table, and the 0024 email-match policies and token-less functions are dropped |
| `0028_checklist_waiting.sql` | Checklist items can be marked `waiting` (on a recommender, a registrar, a fee-waiver decision): one value added to `checklist_status` |
| `0029_applicant_activities.sql` | Activities and experience tracker: `applicant_activities` (category, role, organization, dates, hours, résumé flag), owner-only RLS, app-role grant. Not an advisor sharing category |
| `0030_goals_follow_up.sql` | `applicant_profiles.goals` (the student's own goals, at most 2,000 characters; private like notes, never shared with an advisor or sent to the AI advisor) and `recommenders.follow_up_on` (a planned check-in date, shown in notifications). Additive, nullable |
| `0031_scholarship_finder.sql` | Scholarship Finder. Extends `external_scholarships` (keeps `url`, which the app calls `sourceUrl`, so the live release keeps working while it is applied; adds sponsor type, application URL, numeric USD min/max, geography scope/states/note, audience stages, renewable, opening date, deadline kind/cycle, recurrence, recorded availability, per-field evidence jsonb, verification and automatic-check columns) with CHECK constraints, and a public RLS policy that exposes verified rows only. New tables: `external_scholarship_practice_areas`, `external_scholarship_revisions` and `external_scholarship_checks` (no app-role policy), and `saved_scholarships` (owner-only RLS; WITH CHECK requires the scholarship to be listed; status, notes, own date-only deadline, award amount only when awarded). Adds `scholarships` to `ingestion_job`. Additive |
| `0032_resource_library.sql` | Resource Library: `library_resources` (public catalog of official outside resources: 1–6 of 20 categories, audience, organization and resource type, `https` source URL, verification status with a required date when verified, latest link status, `active`/`retired` lifecycle with who, when and why; never deleted), `library_resource_checks` (append-only link-check history, no app-role access) and `saved_resources` (private bookmarks with an optional note; owner-only RLS whose WITH CHECK also requires an existing resource). Adds `resources` to `ingestion_job`. Loaded by `npm run data:resources`; `-- check` re-checks links and flags moved or broken ones for review |
| `0035_portal_completion.sql` | Application portal: `notification_preferences` (muted notification categories per student, owner-only RLS, CHECK against the category list), `recommendation_tracking.school_status` (`to_assign`/`assigned_in_lsac`/`received`, as the student records it), and `applicant_institutions` (every college attended, with a student-recorded LSAC transcript status; owner-only RLS, not an advisor sharing category). Additive |
| `0036_bar_requirements.sql` | Public `bar_jurisdiction_facts`: NCBE bar admission requirement facts per jurisdiction and field, with source, page date, date read and verification status; a changed value supersedes the old row (partial unique index on the active row), and `ingestion_job` gains `bar_requirements`. Additive |
| `0037_jd_next_essay_comments.sql` | JD-Next and advisor essay comments. `applicant_test_scores.test` allows `jd_next`; new `jd_next_score` with CHECKs for JD-Next's published scale (400–1,000 in 10-point steps) and for being set only on a JD-Next row; the existing `test_non_lsat_official` keeps it official-only, and advisors read it under the existing `lsat` share policy. New `essay_version_comments` (an advisor's comment on one saved essay version): a composite foreign key to `essay_versions (id, essay_id, user_id)` (backed by the new unique index `essay_versions_identity_uq`), a BEFORE INSERT trigger that stamps the author's display name, creation time and an open state, and RLS: the student reads every comment and may update only `resolved_at`/`resolved_by` (column grant); the advisor reads and inserts only their own comments and only while `app_has_share(student, 'essay', essay_id)`. No DELETE grant, so revoking or ending a connection never deletes a comment. Additive |
| `0038_admissions_contact.sql` | `law_schools.admissions_email`, the J.D. admissions office's address as printed on the school's own pages, with a CHECK for a single lower-case address. Proposed by the admissions crawl as a candidate change and published only after review, like `financial_aid_url`. Additive |
| `0039_advisor_usage.sql` | Public `advisor_usage`: one row per AI advisor model call with the model, outcome (`answered`, `withheld`, `failed`), token counts and the cost the AI Gateway reported. No user id and no question or answer text. CHECKs keep counts and cost non-negative; a missing cost stays null. Additive |
| `0041_portal_gaps.sql` | `admissions_decisions.second_deposit_paid` (default false) and `second_deposit_paid_on`, the second seat deposit's paid flag and date like the first; `advising_appointments.preferred_date`, the day a student asks for when requesting an appointment (date-only; the calendar shows it as an unconfirmed appointment until the advisor confirms). Existing owner and share policies cover the new columns; no grant to `prelaw_ingest`. Additive |

None of 0013–0039 edits an earlier migration or deletes data. All are additive except 0027, which drops the 0024 invitation policies and functions that accepted invitations without a token (they held no data) and revokes the app role's direct access to `advising_invitations`.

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
- **LSAT (private, RLS):** `applicant_test_scores` also holds official GRE, JD-Next and MPRE rows, each with its own score columns; `lsat_section_results`, `lsat_targets`, `lsat_study_plans`, `lsat_study_sessions`, `lsat_journal_entries`. Only `attempt_kind = 'official'` with `attempt_status = 'completed'` counts as an official score anywhere in the app.
- **Careers (public):** `legal_careers` and its child tables. Wage rows are shown only when `verification_status = 'verified'`.
- **Opportunities:** `legal_opportunities` is public for published rows only; candidates, verifications, review actions, pending listing revisions and the source registry are reviewer-only (no app-role policy). `saved_opportunities` is private.
- **Advising:** see [advisor-center.md](advisor-center.md). Students write grants; advisors read student rows only through the `*_advisor_share` policies.
- **Planning:** `financial_scenarios`, `user_interview_answers` (private); `bar_jurisdictions`, `bar_jurisdiction_facts`, `interview_questions`, `advisor_usage` (public).
- **Workspace (private, RLS):** `applicant_profiles`, `applicant_test_scores`, `saved_schools` + `saved_school_status_history`, `applications` + `application_status_history`, `application_checklist_items`, `user_essays`, `essay_versions`, `essay_version_comments`, `essay_school_links`, `recommenders`, `recommendation_tracking`, `user_documents`, `user_document_blobs`, `user_deadlines`, `admissions_decisions`, `user_scholarship_offers`, `user_notes`, `applicant_institutions`, `notification_preferences`.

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
