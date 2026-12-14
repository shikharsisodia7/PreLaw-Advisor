@AGENTS.md

# PreLaw Advisor — working notes for agents

Read `README.md` and `docs/` first. The rules below are product invariants, not style preferences.

## Invariants

- **Never fabricate data.** Every school fact comes from an official source (ABA disclosures, ABA Council list, the school's own site) and is stored with provenance. If a value is unknown, store nothing and render "Not reported", never 0.
- **Never overwrite a prior year.** Facts are keyed by report year. Changes go through `applyRecord` (`src/ingest/store.ts`), which writes revisions or candidate changes.
- **Uncertain data goes to review.** Failed validation, override-protected fields and every crawled current-cycle requirement become `candidate_changes`. Never auto-publish crawler output.
- **No rankings, no admission probabilities, no "winner"** in comparisons. Positioning is descriptive against published percentiles.
- **No LSAC scraping, no commercial ranking scraping.** Respect robots.txt (`politeFetch(..., { respectRobots: true })`).
- **Independent branding.** The site seal in `public/brand/` is supplied by the site owner and is the only mark used; it depicts a mission church and so resembles Santa Clara University's, which the owner has accepted. Do not add any other institution's marks, seal or typography, and never imply affiliation: the footer disclaimer must stay verbatim.
- **Private data only through `withUserScope(userId, fn)`.** It sets the RLS context. Never query workspace tables with the owner connection from request code.
- **Say "areas of law", never "law majors".** Law school has no majors. Areas are described and never ranked, and no school is called best for an area.
- **A school is linked to an area only by evidence.** Read `school_practice_area_evidence` (verified link to a verified program from the school's own site). A keyword match creates a candidate and nothing more.
- **A major is not a predictor.** CIP codes record what an applicant studied. Never score, weight or rank by major, and always keep the applicant's own wording.
- **Keep degree types apart.** J.D. formats, joint degrees, post-J.D. degrees, non-J.D. degrees and certificates are different things. The ABA approves J.D. programs only; for other degrees say "acquiescence", never "approved" or "accredited".
- **Explain absence, never fill it.** Use `school_coverage_states`. Rolling admission with no published deadline is a state, not a date. A blocked fetch is not evidence that something does not exist.
- **Never delete history when status changes.** A school that loses approval or a program that disappears is marked, not removed.
- Deadlines are **date-only** (`date` column plus optional time and zone). Never round-trip them through `Date`/UTC.

## Next.js 16 specifics used here

- `src/proxy.ts` replaces middleware. It is an optimistic redirect only, and every page, action and route re-checks auth.
- `params` / `searchParams` are Promises.
- Inline `"use server"` actions may only close over serializable values. Keep helper functions at module scope.
- Unknown slugs call `notFound()` in `generateMetadata` so the response is a real 404 before streaming. Keep `loading.tsx` boundaries scoped (`schools/(directory)/loading.tsx`) so they do not wrap dynamic detail routes. In the workspace there is no group-level `loading.tsx`; each static segment without `[param]` children re-exports `WorkspaceLoading`, and `tests/e2e/navigation.spec.ts` checks that unknown records return 404.
- `getSessionUser` uses `unstable_rethrow` so dynamic-rendering signals are not swallowed.

## Commands

```bash
npm run lint && npm run typecheck && npm test      # fast checks
npm run test:integration                           # needs Postgres (TEST_DATABASE_URL, db name must contain "test")
npm run build && npm run test:e2e                  # E2E on :3100; needs a DB with ingested data
npm run data:<schools|aba509|employment|bar|admissions|practice-areas|majors|programs|area-links|verify|refresh|coverage>
npx tsx scripts/dev/screenshots.ts                 # visual QA at 390/768/1024/1440 into .data/shots
```

CLI scripts load `.env.local` and override the shell environment on purpose. On this developer's machine the shell exports another project's `DATABASE_URL`, so run Next with `env -u DATABASE_URL` locally.

## Design

An established university **application portal** (Common App's UX patterns, original identity), inspired by Santa Clara University's published palette (verified at https://www.scu.edu/umc/brand/colors/): Santa Clara Red `#A32035` (primary), Bronco Red `#862633` (hover/strong, utility bar), charcoal `#252525` text, white pages, light gray `band` field, Stone `#758592` and Sunrise `#FFB600` for rules and chart marks only (both fail AA as text on white). One sans family (Figtree) for headings and text; `font-serif` resolves to it. Pill buttons, 6px controls, 8px panels. Public research pages open with the red masthead band (`PageMasthead`). The signed-in workspace is a portal: `PortalTabs` (one tab per journey stage, from `WORKSPACE_GROUPS` in `src/components/layout/nav-data.ts`) over a section sidebar with completion marks and counts (`workspaceProgress()`), beside a white content panel; the dashboard is full width. Use `WorkspaceHeader`/`WorkspaceSection`, `Panel`, `DataTable`, `FactList`, `CompletionMark`, `ProgressBar`. Tables and structured lists over cards; no gradients, no decorative icons, no fake numbers. Never hard-code a color: use the tokens in `globals.css` so dark mode keeps AA contrast. No SCU seal, wordmark or typography. Full guide: `docs/design-system.md`.

## Gotchas

- A migration that adds a public data table must `GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO prelaw_ingest` (the role the scheduled jobs use; see `docs/ingestion.md#scheduled-refresh`). Private tables get row security and no grant.
- The migrator runs pending migrations in one transaction, so a migration cannot use an enum value it adds. `programs.kind` is text with a foreign key for that reason.
- The area matcher skips wording that review found too general (`TOO_GENERAL` in `area-match.ts`). Add to that list rather than approving weak links.

- The ABA Council page is behind a bot challenge. The `schools` job falls back to installed Chrome via Playwright, then to saved HTML (`--council-html-dir`).
- ABA XLSX files use namespaced SpreadsheetML. `src/ingest/aba/workbook.ts` (fflate) reads them, and exceljs cannot.
- Report-year semantics differ per dataset (bar year N = graduates of N−1). See `docs/data-sources.md`.
- Sign-up is rate limited to 10/hour/IP. The E2E global setup clears auth counters on a _local_ database only.
