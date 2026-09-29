# Ingestion pipeline

All ingestion runs from the CLI (`scripts/data/cli.ts`), never from web requests. Each invocation creates an `ingestion_runs` row with counts, errors and a JSON summary. These are visible in **Admin → Runs**.

```
npm run data:schools      [-- --school <code|name> --council-html-dir <dir> --no-browser]
npm run data:aba509       [-- --year 2025 | --years 2017-2025  --school <code|name> --dry-run]
npm run data:employment   [-- --year 2025 | --years 2011-2025]
npm run data:bar          [-- --year 2026 | --years 2018-2026]
npm run data:admissions   [-- --school <slug> --state CA --limit 20 --dry-run --force-refresh --skip-crawl]
npm run data:practice-areas                      # publish the area-of-law catalog and program types
npm run data:majors       [-- --file <CIPCode2020.csv> --dry-run]
npm run data:programs     [-- --school <slug> --state CA --kind clinic --limit 20 --dry-run --force-refresh]
npm run data:area-links   [-- --school <slug> --area <slug>]
npm run data:verify
npm run data:refresh      # schools + latest 509/employment/bar + verify
npm run data:coverage     [-- --json <file> --md <file>]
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

## World schools (`src/ingest/jobs/world-schools.ts`)

One SPARQL request to the Wikidata query service per run, with an identifying user agent. The job refuses to write if the response has fewer than 800 schools, links schools on the ABA list to their directory entry by website host, and keeps every earlier row. The query service is the one source read without robots.txt, which governs page crawlers; it is a public API meant for programs.
