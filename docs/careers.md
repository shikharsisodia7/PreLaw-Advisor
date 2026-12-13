# Legal Career Explorer

Public pages that describe roles in and around the law, with and without a J.D. Schema: `drizzle/0014_legal_careers.sql` and `src/db/schema/careers.ts`.

## Four concepts kept apart

| Concept                              | Where it lives                                                    | Example      |
| ------------------------------------ | ----------------------------------------------------------------- | ------------ |
| Area of law (what the work is about) | `practice_areas`, catalog in `src/lib/taxonomy/practice-areas.ts` | Patent law   |
| Career setting (where someone works) | `CAREER_SETTINGS` in `src/lib/taxonomy/career-settings.ts`        | Large firm   |
| Legal career (a role or job title)   | `legal_careers`, catalog in `src/lib/careers/`                    | Patent agent |
| Industry (part of the economy)       | `legal_careers.industries` (free labels, never ranked)            | Technology   |

Non-J.D. pathways are careers whose `pathway` is `non_jd` (or `jd_or_other` with `requires_jd = 'not_required'`).

## Code

| Path                                              | Purpose                                                                                                                |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/lib/careers/catalog.ts`, `catalog/*.ts`      | The catalog (84 careers, one file per family). Original wording. Source of truth.                                      |
| `src/lib/careers/builders.ts`                     | `attorney()` defaults for roles that are the practice of law, plus shared requirement wording taken from BLS and NCBE. |
| `src/lib/careers/sources.ts`                      | Every official URL used, read on `CAREERS_RETRIEVED_ON` (2026-12-05).                                                  |
| `src/lib/careers/labor.ts`                        | Verified BLS / O*NET figures (May 2025 wages, 2025–35 projections) keyed by occupation.                                |
| `src/lib/careers/validate.ts`                     | `validateCareerCatalog()`: slugs, references, areas, settings, sources, J.D./license consistency, banned wording.      |
| `src/lib/careers/search.ts`                       | Deterministic search (title, alias, description), filters, grouping, compare parsing.                                  |
| `src/ingest/jobs/careers.ts`                      | `npm run data:careers`: publishes the catalog.                                                                         |
| `src/server/careers.ts`                           | Read models for the pages (public tables, owner connection).                                                           |
| `src/app/careers/**`, `src/components/careers/**` | Pages and components.                                                                                                  |

## Requirement fields

- `requires_jd`: `required`, `common` (shown as "J.D. required for some positions") or `not_required`.
- `requires_license` is about a **law license (bar admission)** only: `required`, `sometimes`, `not_required`. Other credentials (USPTO registration, court reporting licensure or certification, Lobbying Disclosure Act registration, DOJ accreditation) go in `certification`.
- `education_minimum` is the typical minimum. Where no law sets one, the notes say employers decide.
- The validator enforces: `non_jd` ⇒ J.D. not required and minimum below J.D.; `jd` ⇒ J.D. required; license required ⇒ J.D. required.
- Requirement notes repeat only what the cited official page says. Overviews, example days (labeled illustrative) and course lists are general original writing.

## Labor figures

A career gets `soc` only when the BLS occupation genuinely corresponds: every attorney role uses Lawyers (23-1011), with a note that BLS does not break out practice areas. Other mappings: paralegals and legal assistants (23-2011), judicial law clerks (23-1012), judges (23-1023), administrative law judges (23-1021), arbitrators and mediators (23-1022), court reporters (27-3092), compliance officers and analysts (13-1041), regulatory affairs specialists (13-1041.07, figure for 13-1041), law teachers (25-1112), title examiners (23-2093), court clerks (43-4031), law librarians (25-4022). Eleven careers have no corresponding occupation and show "Not reported by an official source".

The job inserts figures as `verified` keyed by (career, SOC, reference period). A row the catalog no longer maps is marked `superseded`, never deleted. Loaders return only `verified` rows (latest by retrieval date).

## The job

```bash
env -u DATABASE_URL npm run data:practice-areas   # areas first: careers link to them by slug
env -u DATABASE_URL npm run data:careers [-- --dry-run]
```

- Validates the catalog; refuses to publish on any problem (errors are recorded on the run).
- Upserts careers by slug; careers that leave the catalog are set to `retired`, never deleted.
- Replaces area links, sources and relationships (stored once with `career_id < related_career_id`).
- Idempotent: a second run updates in place and changes no counts.

## Professional organizations

Each career may carry `organizations`: 1–4 professional associations whose members do that work
(`CareerOrganization` in `src/lib/careers/types.ts`: name, https URL, a one-line `focus` in our
own words, `readOn` date and the page title seen). Every URL was fetched with the project's crawler
(`scripts/dev/check-urls.ts`, robots.txt respected) on 2026-12-12. `validateCareerCatalog()`
rejects more than four, non-https or duplicate URLs, a missing page title, a `readOn` that is not
a date, and ranking words in `focus`.

Coverage: **79 of 84 careers** have entries (139 links to 87 distinct associations). No
americanbar.org page is used, because the ABA answers the crawler with HTTP 403. The five
careers without entries are antitrust attorney, agricultural and food attorney, construction
attorney, election law attorney and dispute resolution case manager: their associations refused
the crawler (403 or robots.txt) or no fitting association was found. Refused sites included ACC,
NFPA, NALS, SCCE, HCCA, FDLI, ACREL, COPAA, CLINIC, NAAG, NACBA and the American Agricultural Law
Association.

`/careers/[slug]` shows them in the "Professional organizations" section as an alphabetical table
(organization, who it serves, the date the site was read). A career with none keeps the general
list of professional associations from the Resource Library.

## Pages

| Route                    | What it shows                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers`               | Search plus GET filters (`q`, `family`, `pathway`, `jd`, `license`, `education` = "up to", `setting`, `area`), results grouped by family with requirement badges, the area/role/setting/industry explainer, and checkboxes that submit to compare.                                                                                                                               |
| `/careers/[slug]`        | The 16 profile sections (overview, responsibilities, example day, employers, education, licensing, majors, courses, clinics, internships, skills, progression, salary, outlook, official sources, related careers), linked areas of law, and schools with verified program evidence in those areas (`school_practice_area_evidence`). Unknown slugs 404 from `generateMetadata`. |
| `/careers/compare?c=a,b` | Up to four careers side by side; extra or unknown slugs are reported. No winner.                                                                                                                                                                                                                                                                                                 |
| `/careers/pathways`      | J.D. vs non-J.D. routes, which roles need a law license, and why an LL.M., M.L.S./M.S.L./J.M. or S.J.D. does not by itself qualify anyone to practise.                                                                                                                                                                                                                           |

`/degrees` gained a "Degrees at a glance" section (all J.D. formats, 3+3, LL.M., S.J.D./J.S.D., M.L.S./M.S.L./J.M., joint degrees and example pairings). It keeps the database-driven program types and verified pairings, and says "acquiescence" for every non-J.D. degree.

## Tests

```bash
npx vitest run --project unit tests/unit/careers.test.ts
TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_careers \
  env -u DATABASE_URL npx vitest run --project integration tests/integration/careers.test.ts
```

## Updating the catalog

1. Edit or add an entry in `src/lib/careers/catalog/<family>.ts`. Cite only URLs in `sources.ts`; add a new source only after reading the page.
2. New labor figures go in `labor.ts` with the release's reference period. Keep the old release's figures out of the catalog; the job supersedes them.
3. Run the unit tests (the validator runs there), then `npm run data:careers`.
