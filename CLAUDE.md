@AGENTS.md

# PreLaw Advisor — working notes for agents

Read `README.md` and `docs/` first. The rules below are product invariants, not style preferences.

## Invariants

- **Never fabricate data.** Every school fact comes from an official source (ABA disclosures, ABA Council list, the school's own site) and is stored with provenance. If a value is unknown, store nothing and render "Not reported", never 0.
- **Never overwrite a prior year.** Facts are keyed by report year. Changes go through `applyRecord` (`src/ingest/store.ts`), which writes revisions or candidate changes.
- **Uncertain data goes to review.** Failed validation, override-protected fields and every crawled current-cycle requirement become `candidate_changes`. Never auto-publish crawler output.
- **No rankings, no admission probabilities, no "winner"** in comparisons. Positioning is descriptive against published percentiles.
- **No LSAC scraping, no commercial ranking scraping.** Respect robots.txt (`politeFetch(..., { respectRobots: true })`).
- **Independent branding.** No Santa Clara University (or any institution's) marks, seal, typography or implied affiliation. The footer disclaimer must stay verbatim.
- **Private data only through `withUserScope(userId, fn)`.** It sets the RLS context. Never query workspace tables with the owner connection from request code.
- Deadlines are **date-only** (`date` column plus optional time and zone). Never round-trip them through `Date`/UTC.

## Next.js 16 specifics used here

- `src/proxy.ts` replaces middleware. It is an optimistic redirect only, and every page, action and route re-checks auth.
- `params` / `searchParams` are Promises.
- Inline `"use server"` actions may only close over serializable values. Keep helper functions at module scope.
- Unknown slugs call `notFound()` in `generateMetadata` so the response is a real 404 before streaming. Keep `loading.tsx` boundaries scoped (`schools/(directory)/loading.tsx`) so they do not wrap dynamic detail routes.
- `getSessionUser` uses `unstable_rethrow` so dynamic-rendering signals are not swallowed.

## Commands

```bash
npm run lint && npm run typecheck && npm test      # fast checks
npm run test:integration                           # needs Postgres (TEST_DATABASE_URL, db name must contain "test")
npm run build && npm run test:e2e                  # E2E on :3100; needs a DB with ingested data
npm run data:<schools|aba509|employment|bar|admissions|verify|refresh|coverage>
```

CLI scripts load `.env.local` and override the shell environment on purpose. On this developer's machine the shell exports another project's `DATABASE_URL`, so run Next with `env -u DATABASE_URL` locally.

## Gotchas

- The ABA Council page is behind a bot challenge. The `schools` job falls back to installed Chrome via Playwright, then to saved HTML (`--council-html-dir`).
- ABA XLSX files use namespaced SpreadsheetML. `src/ingest/aba/workbook.ts` (fflate) reads them, and exceljs cannot.
- Report-year semantics differ per dataset (bar year N = graduates of N−1). See `docs/data-sources.md`.
- Sign-up is rate limited to 10/hour/IP. The E2E global setup clears auth counters on a _local_ database only.
