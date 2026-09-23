# Ingestion pipeline

All ingestion runs from the CLI (`scripts/data/cli.ts`), never from web requests. Each invocation creates an `ingestion_runs` row with counts, errors and a JSON summary. These are visible in **Admin → Runs**.

```
npm run data:schools      [-- --school <code|name> --council-html-dir <dir> --no-browser]
npm run data:aba509       [-- --year 2025 | --years 2017-2025  --school <code|name> --dry-run]
npm run data:employment   [-- --year 2025 | --years 2011-2025]
npm run data:bar          [-- --year 2026 | --years 2018-2026]
npm run data:admissions   [-- --school <slug> --limit 20 --dry-run]
npm run data:verify
npm run data:refresh      # schools + latest 509/employment/bar + verify
npm run data:coverage     [-- --json <file> --md <file>]
```

One school failing never aborts a batch. The failure is recorded in `ingestion_errors` and summarised at the end.

## Jobs

| Job          | Source                                                                                                           | Writes                                                                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schools`    | ABA disclosure school lists (all datasets) + Council approved-schools list + each school's latest 509 PDF header | `law_schools`, aliases, `accreditation_records`. Council entries are matched to disclosure schools by global name-similarity assignment. Council-only schools (e.g. a teach-out) are kept with status from the Council list. |
| `aba509`     | `GetAllCompilationData` per 509 section                                                                          | admissions, enrollment, scholarships, conditional scholarships, tuition, cost of attendance, attrition, transfers, faculty, curriculum, basics                                                                               |
| `employment` | `GenerateEQCompilationReport` (XLSX)                                                                             | `employment_reports` + `employment_outcomes` per category                                                                                                                                                                    |
| `bar`        | `GenerateBarPassageCompilationReport` first-time + ultimate (XLSX)                                               | `bar_passage_reports` + per-jurisdiction outcomes                                                                                                                                                                            |
| `admissions` | (1) 509 "Basics" text for the prior cycle; (2) crawl of each school's official site for the current cycle        | Prior-cycle ABA-reported requirements. Dated deadlines are auto-verified; undated ones go to review. Current-cycle findings are **always** pending candidates. Crawl health goes to `crawl_targets`.                         |
| `verify`     | Database                                                                                                         | Re-runs validation rules on verified data, flags stale schools and deadline sanity problems                                                                                                                                  |
| `coverage`   | Database                                                                                                         | `docs/coverage/COVERAGE.md` + `coverage.json`                                                                                                                                                                                |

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
