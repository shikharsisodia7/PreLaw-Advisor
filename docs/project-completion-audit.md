# Project completion audit

A requirement-by-requirement record of the "Comprehensive Product Completion, Common App Design
Overhaul, Data Verification and Production Readiness" work. It starts from a fresh baseline taken on
2026-12-12 from `main` at `87c16cd` and the live site, and does not rely on earlier reports.

Branch: `feat/comprehensive-completion`. Production: https://prelaw-advisor.vercel.app/.

## Status vocabulary

| Status                                  | Meaning                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------ |
| Complete and production-verified        | Merged, deployed and checked on the live site                            |
| Implemented but not production-verified | Done on the branch, passing checks locally, not yet deployed             |
| Partially implemented                   | Some of the requirement is done; the gap is listed                       |
| Missing                                 | Not started                                                              |
| Broken                                  | Present but not working                                                  |
| Blocked by external dependency          | Needs something outside the repository (credentials, approval, a source) |
| Not applicable                          | Does not apply, with the reason                                          |

Nothing on this branch is deployed yet. Merging and deploying wait for the owner's authorization
(see [Authorization needed](#authorization-needed)).

## Baseline (2026-12-12, before any change)

Checks on `main` at `87c16cd`:

| Check                  | Result                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `npm run lint`         | 0 errors                                                                                      |
| `npm run typecheck`    | pass                                                                                          |
| `npm test` (unit)      | 379 / 379 passed, 24 files                                                                    |
| `npm run format:check` | pass                                                                                          |
| `npm audit`            | 0 vulnerabilities                                                                             |
| GitHub CI and CodeQL   | green on `main`                                                                               |
| CodeQL alerts          | 0 open                                                                                        |
| Dependabot alerts      | 0 open                                                                                        |
| Secret-scanning alerts | 0 open                                                                                        |
| SonarQube Cloud        | 285 open issues, all code smells (199 minor, 86 major); 0 bugs, 0 vulnerabilities, 0 hotspots |
| Repository visibility  | public (unchanged; not changed without authorization)                                         |

Production database (read-only queries in a `BEGIN READ ONLY` transaction):

| Table                         | Rows   |
| ----------------------------- | ------ |
| `law_schools`                 | 198    |
| `world_law_schools`           | 1,051  |
| `programs`                    | 2,839  |
| `program_practice_area_links` | 1,490  |
| `application_deadlines`       | 914    |
| `admissions_requirements`     | 1,925  |
| `test_policies`               | 317    |
| `essay_prompts`               | 281    |
| `recommendation_requirements` | 170    |
| `legal_opportunities`         | 26     |
| `external_scholarships`       | 0      |
| `advising_resources`          | 0      |
| `school_coverage_states`      | 1,350  |
| `practice_areas`              | 86     |
| `legal_careers`               | 84     |
| `bar_jurisdictions`           | 56     |
| `candidate_changes`           | 37,901 |
| `auth_user`                   | 1      |
| `applications`                | 0      |

Candidate changes by status: auto-approved 12,783, approved 5,684, rejected 2,257, superseded
17,177. `reviewed_by` is null on every row; reviewed rows carry the note prefix
"[Claude (AI assistant) - delegated review for the site owner]".

## §19 Production migrations

| Item                          | Detail                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status                        | Complete and production-verified (for 0000–0030)                                                                                                                                                                                                                                                                                                                                                                   |
| Evidence                      | `drizzle.__drizzle_migrations` in production has 31 rows. The SHA-256 of every local `drizzle/*.sql` matches its recorded hash (0028 `d7085d164480…`, 0029 `baf0bbc34668…`, 0030 `a18699fdf4c5…`). The schema confirms each: the `checklist_status` enum has `waiting` (0028), `applicant_activities` exists with RLS and `applicant_profiles.goals` exists (0029), and `recommenders.follow_up_on` exists (0030). |
| Verification method           | Read-only SQL against production; hashes compared locally                                                                                                                                                                                                                                                                                                                                                          |
| New migrations on this branch | Added by the feature work below (0031 onward). Not applied to production. Each must be tested on a production-like copy first (done on a restored copy of production public data in a local Postgres 18), checked for destructive statements, and applied only with the owner's authorization after confirming a Neon backup or branch exists.                                                                     |

## §4 Common App-style design overhaul

| Requirement                                                                                                                                              | Status                                  | Evidence / files                                                                                                                                                              | Remaining                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Utility bar in a lighter secondary color                                                                                                                 | Implemented but not production-verified | `site-header.tsx`, `--utility` tokens in `globals.css`                                                                                                                        | —                                                                                             |
| Large rounded site search with suggestions and keyboard access                                                                                           | Implemented but not production-verified | `site-search.tsx` (ARIA combobox: arrows, Enter, Escape, Ctrl/⌘K, `/`, live result count), `quick-search.ts`, `/api/quick-search` now also returns careers                    | —                                                                                             |
| Utility menus for advisors, institutions, data and methodology                                                                                           | Implemented but not production-verified | `UTILITY_GROUPS` in `nav-data.ts`; `/for-advisors`, `/for-institutions`                                                                                                       | Advisor resources link depends on the Resource Library merge                                  |
| Primary nav: Find law schools, About, Explore law, Prepare, Apply, Pay                                                                                   | Implemented but not production-verified | `NAV_GROUPS`, `DIRECTORY_LINK`, `desktop-nav.tsx`. Short labels below 1440 px, full labels at 1440 px and up; measured with no overflow at 1280, 1366, 1440, 1536 and 1920    | —                                                                                             |
| Transparent over the homepage photograph, white and sticky on scroll                                                                                     | Implemented but not production-verified | `header-shell.tsx` (`data-overlay`), `.photo-hero`                                                                                                                            | —                                                                                             |
| Accessible dropdowns (Escape closes, focus returns)                                                                                                      | Implemented but not production-verified | `MenuRow` in `desktop-nav.tsx`; E2E check added in `tests/e2e/public.spec.ts`                                                                                                 | Run E2E against a full build                                                                  |
| Mobile navigation                                                                                                                                        | Implemented but not production-verified | `mobile-nav.tsx`; screenshot at 390 px                                                                                                                                        | —                                                                                             |
| Immersive photographic hero, one primary CTA, no directory widget                                                                                        | Implemented but not production-verified | `src/app/page.tsx`; Unsplash License photos with credits in `src/assets/photos/credits.ts`, listed on `/about`                                                                | —                                                                                             |
| Four-stage journey panel: one rectangle, four columns, thin rules                                                                                        | Implemented but not production-verified | `components/home/journey-panel.tsx`                                                                                                                                           | Scholarship and fee-waiver links depend on the Scholarship Finder and Resource Library merges |
| Homepage sections (school search, profession, admissions, preparation, experience, paying, scholarships, applications, advisor, data, FAQ, institutions) | Implemented but not production-verified | `src/app/page.tsx`, `components/home/editorial.tsx`, `faq.tsx`; counts from `homeFacts()`, hidden rather than invented when unreadable                                        | —                                                                                             |
| Less burgundy, no gradients or card grids                                                                                                                | Implemented but not production-verified | Mastheads now take red, slate or sand tones (`PageMasthead tone`); slate and sand bands on the homepage. The only gradient is the photo scrim, which exists for text contrast | Review remaining red mastheads page by page                                                   |
| Footer                                                                                                                                                   | Implemented but not production-verified | `site-footer.tsx`; the independence notice is verbatim                                                                                                                        | —                                                                                             |
| No Common App code, logos, trademarks or unlicensed photos                                                                                               | Complete on the branch                  | Original markup and CSS; each photo checked as "Free Photo on Unsplash" on 2026-12-12                                                                                         | —                                                                                             |

## Feature areas

| Area                                    | Status                                      | Notes                                                                                                                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| §5–6 Data completeness and verification | Partially implemented (in progress)         | Deadlines are the first priority, then programs, area mapping and requirements. Work runs on a copy of production public data; review decisions are saved under `docs/coverage/decisions/`. Value coverage and resolved coverage (value or explained state) are reported separately. |
| §7 School discovery                     | Partially implemented                       | The directory already has filters, sort, list and map, and comparison. This pass adds site-wide search and a home entry point; directory rebuild items still to be audited one by one.                                                                                               |
| §8 School profiles                      | Partially implemented                       | Existing tabs (overview, admissions, costs, outcomes, programs, areas, requirements). Gaps to be listed after the coverage pass.                                                                                                                                                     |
| §9 Scholarship Finder                   | Partially implemented (in progress)         | `external_scholarships` had 0 rows in production. A finder with only officially sourced, reviewed listings is being built; listings go through review before they are published.                                                                                                     |
| §10 Resource Library                    | Partially implemented (in progress)         | `advising_resources` had 0 rows in production.                                                                                                                                                                                                                                       |
| §11 Experience Finder expansion         | Partially implemented (in progress)         | 26 verified opportunities in production. Expansion only from official pages, each through review.                                                                                                                                                                                    |
| §12 Student portal workflows            | Partially implemented (in progress)         | Applications, profile and goals, activities, recommender follow-ups, essays and documents, notifications, calendar and ICS export.                                                                                                                                                   |
| §13 LSAT/GRE center                     | Partially implemented                       | `/lsat` and `/lsat-guide` exist; to be audited.                                                                                                                                                                                                                                      |
| §14 Financial planning                  | Partially implemented                       | `/finances`, `/costs`, `/costs-and-outcomes` exist; to be audited.                                                                                                                                                                                                                   |
| §15 Bar and careers                     | Partially implemented                       | `/bar-admission` (56 jurisdictions), `/careers` (84 careers).                                                                                                                                                                                                                        |
| §16 AI advisor                          | Blocked by external dependency (production) | Production has no `AI_MODEL` or `AI_GATEWAY_API_KEY`; AI Gateway in production authenticates by OIDC, so the model choice must be configured by the owner. Prompt-injection behavior to be tested locally.                                                                           |
| §17 Advisor portal                      | Partially implemented                       | See `docs/advisor-center.md`; to be audited.                                                                                                                                                                                                                                         |
| §18 Admin console                       | Partially implemented                       | See `docs/admin.md`; to be audited.                                                                                                                                                                                                                                                  |
| §20 Automated data refresh              | Partially implemented                       | `npm run data:refresh` exists; scheduling not yet configured.                                                                                                                                                                                                                        |
| §21 Security                            | Baseline clean                              | 0 CodeQL, Dependabot and secret-scanning alerts; 285 Sonar code smells to reduce, never suppress.                                                                                                                                                                                    |
| §22 Infrastructure and SCU handoff      | Missing                                     | A handoff document will describe hosting, data upkeep and roles. It will not claim SCU approval, compliance or hosting.                                                                                                                                                              |
| §23 WCAG 2.2 AA                         | Partially implemented                       | Existing `tests/e2e/a11y.spec.ts`; new header and homepage to be scanned.                                                                                                                                                                                                            |
| §24 Performance                         | Missing measurement                         | LCP, INP and CLS to be measured on a production build.                                                                                                                                                                                                                               |
| §25 Tests                               | In progress                                 | Baseline 379 unit tests pass; integration and E2E to run against the test database and a full build.                                                                                                                                                                                 |
| §26 Screenshots                         | In progress                                 | Before shots of production and reference shots taken; after shots at 1440 and 390 taken during design work.                                                                                                                                                                          |
| §27 Production smoke tests              | Blocked until deploy                        | Will use a synthetic test account only, never real student records.                                                                                                                                                                                                                  |

## Authorization needed

These steps change production or are hard to reverse, so they wait for the owner:

1. Applying new migrations (0031 onward) to the production database, after a Neon backup or branch.
2. Writing curated public data (scholarships, resources, opportunities, coverage decisions) to
   production.
3. Merging the pull request and deploying to production.
4. Configuring the AI model in production.

## Change log

- 2026-12-12: Baseline recorded. Header, navigation, masthead tones, homepage, footer,
  `/for-advisors` and `/for-institutions` implemented on the branch; unit tests, lint, typecheck and
  formatting pass.
