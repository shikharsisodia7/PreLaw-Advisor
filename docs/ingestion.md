# Ingestion pipeline

All ingestion runs from the CLI (`scripts/data/cli.ts`), never from web requests. Each invocation creates an `ingestion_runs` row with counts, errors and a JSON summary. These are visible in **Admin → Runs**.

```
npm run data:schools      [-- --school <code|name> --council-html-dir <dir> --no-browser]
npm run data:aba509       [-- --year 2025 | --years 2017-2025  --school <code|name> --dry-run]
npm run data:employment   [-- --year 2025 | --years 2011-2025]
npm run data:bar          [-- --year 2026 | --years 2018-2026]
npm run data:admissions   [-- --school <slug> --state CA --limit 20 --dry-run --force-refresh --skip-crawl]
npm run data:admissions -- --contacts-only            # admissions email + financial aid page only
npm run data:practice-areas                      # publish the area-of-law catalog and program types
npm run data:majors       [-- --file <CIPCode2020.csv> --dry-run]
npm run data:programs     [-- --school <slug> --state CA --kind clinic --limit 20 --dry-run --force-refresh]
npm run data:area-links   [-- --school <slug> --area <slug>]
npm run data:verify
npm run data:refresh      # schools + latest 509/employment/bar + verify
npm run data:coverage     [-- --json <file> --md <file>]
npm run data:links        [-- --school <slug> --limit 50]
npm run data:reconcile509 -- --year 2025 [--school <slug>]
npm run data:queue        [-- --max 10]      # jobs an admin queued in the console
```

One school failing never aborts a batch. The failure is recorded in `ingestion_errors` and summarised at the end.

## Jobs

| Job              | Source                                                                                                           | Writes                                                                                                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schools`        | ABA disclosure school lists (all datasets) + Council approved-schools list + each school's latest 509 PDF header | `law_schools`, aliases, `accreditation_records`. Council entries are matched to disclosure schools by global name-similarity assignment. Council-only schools (e.g. a teach-out) are kept with status from the Council list. |
| `aba509`         | `GetAllCompilationData` per 509 section                                                                          | admissions, enrollment, scholarships, conditional scholarships, tuition, cost of attendance, attrition, transfers, faculty, curriculum, basics                                                                               |
| `employment`     | `GenerateEQCompilationReport` (XLSX)                                                                             | `employment_reports` + `employment_outcomes` per category                                                                                                                                                                    |
| `bar`            | `GenerateBarPassageCompilationReport` first-time + ultimate (XLSX)                                               | `bar_passage_reports` + per-jurisdiction outcomes                                                                                                                                                                            |
| `admissions`     | (1) 509 "Basics" text for the prior cycle; (2) crawl of each school's official site for the current cycle        | Prior-cycle ABA-reported requirements. Dated deadlines are auto-verified; undated ones go to review. Current-cycle findings are **always** pending candidates. Crawl health goes to `crawl_targets`.                         |
| `verify`         | Database                                                                                                         | Re-runs validation rules on verified data, flags stale schools and deadline sanity problems                                                                                                                                  |
| `coverage`       | Database                                                                                                         | `docs/coverage/COVERAGE.md` + `coverage.json`                                                                                                                                                                                |
| `practice-areas` | `src/lib/taxonomy/practice-areas.ts` and `program-types.ts`                                                      | `practice_areas`, aliases, relationships, sources, `program_types`. The catalog is validated first (unique slugs and aliases, known parents, a source for every area) and is not published if validation fails.              |
| `majors`         | NCES CIP 2020 CSV                                                                                                | `cip_fields`, `cip_field_aliases`. Refuses a file with fewer than 2,000 codes, so a truncated download cannot replace the taxonomy. Links legacy free-text majors without changing the applicant's wording.                  |
| `programs`       | Each school's own site                                                                                           | Pending `programs` candidates with the page URL, the printed text and a snapshot. Sets the `programOfferings` coverage state.                                                                                                |
| `area-links`     | Verified programs in the database                                                                                | Pending `program_practice_area_links` candidates. Sets the `practiceAreaMapping` coverage state.                                                                                                                             |

## Programs (`src/ingest/programs/extract.ts`, `src/ingest/jobs/programs.ts`)

1. **Stay on the school's site.** `withinSchoolSite(url, base)` requires the same host, and the same path prefix when the law school is a section of a university site (`umt.edu/law/`). Links that leave the site are not followed and not recorded.
2. **Discover.** Links are scored by wording (clinics, certificates, joint degrees, centers, journals) and news, people, admissions and file links are excluded.
3. **Extract.** A name is kept when it is title-like and names a specific program. Headings, headlines, navigation labels, course numbers, student organizations and non-academic centers are dropped. Joint degrees are recognised by the pairing itself and normalized ("JD/MBA" becomes "J.D./M.B.A."). An unknown degree never produces a pairing.
4. **Queue.** Every finding fails the `crawled_value_requires_admin_review` check, so nothing is published by the crawler.
5. **Removal.** A verified program not seen for 120 days produces a removal candidate. Programs are marked `removed`, never deleted.

Parser version: `programs-generic-v3`. The HTML is parsed as data. Scripts, styles, forms and iframes are removed before reading, and nothing from a page is executed or rendered.

## Admissions email and financial aid page (`src/ingest/admissions/contacts.ts`)

The admissions crawl also reads two school-level contact details into review. `--contacts-only` runs just this stage: no ABA stage, no requirement or deadline proposals, no coverage-state refresh and no change to the recorded admissions page.

1. **Email.** Addresses are read from `mailto:` links and page text on the school's own admissions pages, with the words around them. When those pages print none, one admissions contact page linked from them is read. An address is proposed only when it is on the school's own registrable domain and tied to admissions (by its name, such as `lawadmissions@`, or the words around it), or when it is on another domain and the page states it as the admissions contact. Addresses of other offices or programs (LL.M., financial aid, registrar…) and named people's addresses are refused. Addresses a site hides from automated readers (Cloudflare email protection, scripts) are not decoded.
2. **Financial aid page.** Same-site links whose path or text name financial aid are scored from the homepage and the admissions pages. The best is read, and it is proposed only when it is an HTML page on the school's site whose title or main heading names financial aid, and not only for undergraduate or LL.M. students.
3. **Queue.** Both are `law_schools` field candidates (`admissionsEmail`, `financialAidUrl`) that fail `crawled_value_requires_admin_review`, with the page snapshot and the page's own words as evidence. The profile shows a value only with the approved revision's source page and date, and "Not reported" otherwise. A replayed decision is applied only when the re-read page still shows the email, or is still a financial aid page.

Parser version: `admissions-contacts-v1`.

## Area-of-law links (`src/lib/taxonomy/area-match.ts`)

Only clinics, certificates, concentrations, centers and externships can be evidence. A link is proposed when a verified program's name contains a term for an area, matched on whole words. Wording that review found too general ("advocacy", "innovation", "social justice", "community development") proposes nothing, and some terms are read in context ("intellectual property law" is not real estate). When a subarea and its parent both match, only the subarea is proposed. A keyword match is a lead for a reviewer and is never published on its own.

## Coverage states (`src/ingest/coverage-states.ts`)

`school_coverage_states` holds one state per school and dimension, and per cycle for admissions dimensions.

| State                                | Meaning                                                    | Resolved |
| ------------------------------------ | ---------------------------------------------------------- | -------- |
| `verified_present`                   | Value read from an official source and reviewed            | yes      |
| `verified_not_published`             | The school does not publish it                             | yes      |
| `verified_not_applicable`            | Does not apply (for example, teach-out)                    | yes      |
| `verified_rolling_no_fixed_deadline` | Rolling admission and no fixed deadline. No date is stored | yes      |
| `verified_source_unavailable`        | No official source exists                                  | yes      |
| `retrieval_blocked`                  | Site refused retrieval or could not be reached             | no       |
| `pending_review`                     | Read from the site, awaiting review                        | no       |
| `parse_failed`                       | Page retrieved, item could not be read                     | no       |
| `stale`                              | Verified for an earlier cycle only                         | no       |

A reviewer's state is never overwritten by ingestion, except by `verified_present`. With `keepVerified`, a blocked or empty crawl never replaces a resolved state. The coverage report gives **value coverage** (schools with a verified value) and **resolved coverage** (value or verified explanation) separately.

## Page cache

`politeFetch(url, { cache: true })` stores pages under `CRAWL_CACHE_DIR` (default `.data/crawl-cache`, git-ignored) for `CRAWL_CACHE_TTL_HOURS` (default 72), so a parser change can be re-run without fetching every school again. `--force-refresh` bypasses it.

## Fetching (`src/ingest/http.ts`)

- Identifies itself with a descriptive User-Agent (`CRAWLER_USER_AGENT`).
- Enforces a minimum interval per host and bounded global concurrency (`CRAWLER_CONCURRENCY`, default 4).
- Times out and retries transient failures with exponential backoff. It never retries 4xx except 429, waits at least `Retry-After`, and gives up when asked to wait over a minute.
- Honors robots.txt `Crawl-delay` (capped at 30 s).
- Checks `robots.txt` for every crawled URL. Disallowed URLs are recorded as `robots_disallowed` and skipped.
- If `robots.txt` cannot be read (HTTP 5xx, a timeout, or a TLS failure such as `SELF_SIGNED_CERT_IN_CHAIN`), every URL on that host is refused for the run. It is still recorded as `robots_disallowed`, but the message reads "Not fetched: robots.txt could not be fetched (…)", so the log does not claim the site refused us. Check the site's robots.txt in a browser before calling it blocked.
- Checks content type and size before reading a body.
- A failed fetch is returned as a typed failure and recorded as an error. It is **never** treated as evidence that data does not exist.
- Raw responses are stored in `source_snapshots` with a SHA-256 hash. Unchanged content is detected by hash.

The ABA Council page sits behind a bot challenge. The `schools` job tries plain HTTP, then installed Chrome via Playwright (`CRAWLER_BROWSER_CHANNEL`), then saved HTML from `--council-html-dir`.

## Change detection (`applyRecord` in `src/ingest/store.ts`)

For each parsed record keyed by (school, report year[, category]):

1. **New record, passes validation:** inserted as `verified` with provenance.
2. **New record, fails validation:** _not inserted_. A pending `__record__` candidate change is created with the validation errors.
3. **Existing record, unchanged:** counted as unchanged; nothing is written.
4. **Existing record, changed field:**
   - If the field passes validation and no manual override protects it, it is applied, with a `record_revisions` row holding the old and new values.
   - Otherwise a pending candidate change is created and the published value stays as-is.

Writes are batched with a preload cache. If a batch insert fails, the flush falls back to row-by-row inserts so one bad row cannot poison a batch. Every failure is recorded.

## Validation (`src/ingest/validate.ts`)

Examples: LSAT 120–180 and GPA 0–4.33 with 25th ≤ 50th ≤ 75th percentile; non-negative money; rates within 0–1; counts consistent with totals; ISO dates. Failures route to review rather than publishing.

## Adding a year

The ABA usually publishes 509 data in December, employment in spring, and bar passage in spring. Run the relevant job with `--year`, then `data:verify` and `data:coverage`. Prior years are untouched.

## Reviewer reading (admissions)

The automatic admissions job proposes candidates; a reviewer reading closes what it cannot parse. See "Reading current-cycle admissions by hand" in `admin.md`. `refreshProgramStates` in `practice-area-links.ts` sets the program-offerings coverage state from the reviewed program rows.

A page built by scripts (its text arrives as a JavaScript data blob) gives the plain crawler no
sentences. `admissions-digest.ts --render` reads it in installed Chrome, and robots.txt still
decides. Programs that a person reads on a page the crawler cannot use are recorded with
`scripts/admin/program-record.ts <programs.json> --reviewer "…"`. Each one goes through the review
queue and is approved in the reviewer's name, with the page's own words in the note. A program the
school already lists under the same name is skipped.

## World schools (`src/ingest/jobs/world-schools.ts`)

One SPARQL request to the Wikidata query service per run, with an identifying user agent. The job refuses to write if the response has fewer than 800 schools, links schools on the ABA list to their directory entry by website host, and keeps every earlier row. The query service is the one source read without robots.txt, which governs page crawlers; it is a public API meant for programs.

## Schema-drift guard (`missingRequiredHeaders`, `src/ingest/aba/schema-guard.ts`)

The ABA renames columns between years, and the parsers map only spellings they know. To keep a
rename from silently turning published values into "Not reported":

- **509:** each section lists the columns it cannot do without (median LSAT/GPA, applications,
  offers, first-year class, tuition, enrollment total, and so on). If one is missing the section
  is not imported for that year and a `schema_changed` error names the missing field and the
  headers the file did have. Published data stays as it was.
- **Employment and bar:** these parsers skip unknown categories by design, so the guard is
  dataset-level: a core field (bar-passage-required jobs; first-time takers and pass rate) must
  be readable for at least 80% of the schools in the file.

Known gap the guard reports on purpose: the 2017 "Attrition" compilation served by the ABA has
the enrollment-by-ethnicity layout, so 2017 attrition is not imported.

## Enrollment demographics (2021+)

`enrollment_demographics` holds one row per school, report year and ABA group (Hispanic,
American Indian or Alaska Native, Asian, Black, Native Hawaiian or Pacific Islander, two or more
races, people of color, White, nonresident (2021-2024), unknown, total) with men, women, another
gender identity, prefer not to report, 1L count and J.D. degrees awarded. The ABA prints gender
per J.D. level; the stored gender figures are sums of the printed 1L-4L counts. Files before 2021
use a different gender category ("Other") and are not imported. Validation: gender parts must
sum to the group total, a group cannot exceed the school total, and groups must add up to it.
Faculty Resources adds gender and people-of-color counts; the older "Other" faculty column is not
read as "another gender identity".

## Compilation name spellings

Rows are joined to the ABA school list of the same year by name. Some compilations print their
own spellings (the 2023 employment file prints "CARDOZO SCHOOL OF LAW" for "CARDOZO, YESHIVA
UNIVERSITY"; 2017-2022 509 and bar files print UC Law SF under its new name).
`COMPILATION_NAME_ALIASES` in `jobs/aba509.ts` is a hand-checked list of exact pairs, and a
spelling without "THE" is used only when it identifies one school. Unmatched names appear in the
run summary as `unresolvedNames`; closed schools and the pre-2022 Rutgers campus split are
expected there.

## 509 PDF reconciliation (`npm run data:reconcile509`)

For each school the job downloads its individual Standard 509 PDF, stores it as a snapshot, reads
completed applications, offers, acceptance rate, first-year class, UGPA and LSAT 25/50/75 and
off-campus living cost from their printed labels (`src/ingest/aba/reconcile509.ts`), and compares
them with the compilation import. A disagreement becomes a `pdf_compilation_mismatch` error;
nothing is changed automatically. No language model is used; a PDF that cannot be read is
reported as `pdf_layout_unrecognized`, never filled in. Results are in the coverage report.

## Link check (`npm run data:links`)

Checks every official link the public site shows (school websites, program pages, pages cited for
requirements and deadlines). Only HTTP 404/410 counts as broken (`broken_source_link`). A
401/403/429, robots.txt refusal or timeout is "could not check" (`source_link_blocked`,
`source_link_unreachable`). Nothing is unpublished automatically.

## Scheduled refresh

`.github/workflows/data-refresh.yml` runs every Monday at 14:17 UTC and on demand (Actions → Data
refresh → Run workflow). GitHub runs schedules on a best-effort basis and sometimes skips one; on
2026-12-14 it skipped the Monday run and three of the six-hourly job runs. If the Actions tab shows
no run for a Monday, start one by hand. It runs the current-cycle admissions crawl, re-verifies published
opportunities, checks official links, then runs `data:verify` and the coverage report, which is
kept as a workflow artifact for 90 days. The annual ABA datasets (509, employment, bar passage)
run only when "annual" is ticked on a manual run.

Nothing is published by the schedule: crawled requirements and changed values become candidate
changes in the review queue, and link problems become data-health issues. The ABA Council list
(`data:schools`) is not scheduled because that page sits behind a bot challenge; run it by hand.

The workflow does nothing until the site owner adds the repository secret `PRELAW_DATABASE_URL`.
Each run then writes to that database, so add the secret only once you want the schedule live.

**Use the limited role, not the owner.** Migration 0040 creates `prelaw_ingest`. It can read and
write the public data tables and views (schools, admissions facts, programs, opportunities,
scholarships, resources, sources, snapshots, the review queue, run logs), and it can add to the
admin audit log. It cannot read accounts, sessions, roles or anything a student or advisor saved,
and it cannot change the schema. Create a login for CI as a member of it, then build the secret
from that login on the direct (unpooled) host:

```sql
CREATE ROLE prelaw_refresh LOGIN PASSWORD '<long random password>' IN ROLE prelaw_ingest;
```

```text
postgresql://prelaw_refresh:<password>@<unpooled host>/<database>?sslmode=require
```

These jobs were run under this role against a copy of the data: admissions, programs, area links,
verify, coverage, links, the queue and opportunity re-verification. The ABA dataset jobs write
the same public tables through `applyRecord`. Jobs that touch private
data (`data:majors`, which re-matches applicants' majors, and curated opportunity loads with
`--actor`, which look up the administrator) need the owner connection. Run those by hand.

A migration that adds a public table must also
`GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO prelaw_ingest`; `tests/integration/ingest-role.test.ts`
fails until it does.

**Storage.** The hosted database has a 0.5 GB allowance, and Neon blocks a database that grows past
it. Both workflows set `SNAPSHOT_RETENTION=cited`. After each job, `trimSnapshotArchive`
(`src/ingest/store.ts`) applies the same rule as `scripts/db/sync-public-data.sh` to the snapshots
the job wrote: a page keeps its bytes only while a published or pending row cites it, binary files
keep none, and URL, hash, size and retrieval time stay on every snapshot so the evidence can be
fetched again. Text pages are stored gzip-compressed (`src/ingest/snapshot-bytes.ts`; read them
through `unpackSnapshotBytes`). Before any job runs, `scripts/db/check-reachable.ts` stops the
workflow with a warning once the database reaches 90% of `DB_STORAGE_LIMIT_MB` (512 by default). To
apply the rule to snapshots written before it existed, run `npm run data:trim-snapshots` against
that database.

## Admin-requested jobs (`npm run data:queue`)

Admins queue jobs from **Admin > Data jobs** or a school's data-health page
(`ingestion_job_requests`). A queued job is only a request: web requests never run ingestion.

**Who runs it.** `.github/workflows/data-jobs.yml` runs `npm run data:queue` every six hours
(and on demand) once the repository secret `PRELAW_DATABASE_URL` is set. Without the secret the
workflow does nothing and requests stay queued until an operator runs
`PRELAW_ENV_FILE=.env.neon-prod npm run data:queue` on a trusted machine. The Data jobs page shows
when a runner last picked up a request, so a stalled queue is visible.

**How** (`src/ingest/job-queue.ts`):

- Each request is claimed with `UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED)`, moving it
  `queued → running` in one statement, so concurrent runners never take the same row.
- Only the school slug (for per-school jobs), a four-digit `year` (ABA jobs) and `force-refresh`
  (admissions, programs) are passed from the stored arguments; anything else is dropped.
- The run ids the job started are captured directly (not guessed by time). The request ends
  `succeeded`, or `failed` with the error text when the job throws or its run failed; the last
  run id is linked. One failing request does not stop the others, and the CLI exits non-zero so
  the workflow run shows the failure.
- Finishing is conditional on the row still being `running`. A request still `running` after
  12 hours (`STALE_AFTER_HOURS`; CI stops a job after 3) is marked `failed` with the reason
  "The runner stopped without recording a result" the next time the runner starts.
- A queued `coverage` job rewrites the coverage files on the machine that runs it; on CI that
  checkout is discarded, so run it by hand when the committed report should change.

Covered by `tests/integration/job-queue.test.ts` (order, argument filtering, failures recorded,
three concurrent runners, stale recovery, admin-only queueing) and `tests/unit/role-guards.test.ts`.
