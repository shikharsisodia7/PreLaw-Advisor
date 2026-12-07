# Planning features: finances, bar admission, interviews

Three features added in December 2026. Schema: `drizzle/0017_planning.sql`, `src/db/schema/planning.ts`.

## Financial planning (`/finances`, signed in)

| Route                         | Purpose                                                          |
| ----------------------------- | ---------------------------------------------------------------- |
| `/finances`                   | List scenarios, select some to compare, 2026 federal loan notice |
| `/finances/new`               | Create; optional "Prefill from a school"                         |
| `/finances/[id]`              | Estimate, year-by-year table, repayment, conditional scholarship |
| `/finances/[id]/edit`         | Edit (prefill available here too)                                |
| `/finances/compare?s=id1,id2` | Up to four scenarios side by side (`s` may also repeat)          |

- **Data.** `financial_scenarios` is private (RLS). Read and written only through `withUserScope` in `src/server/finance.ts` and `src/server/actions/finance.ts` (`saveScenario`, `deleteScenario`). Attaching a scenario to an application checks that the application is visible under RLS, and the table's policy enforces the same rule.
- **Math.** `src/lib/finance/math.ts` is pure and unit-tested. Its `ASSUMPTIONS` list is printed on every finance page: compounding annual increase on every cost line; flat aid, support and work income; savings used from year 1 forward; borrowing never negative; principal grossed up for the origination fee (`need / (1 - fee)`); simple in-school interest from each year's disbursement (start of that year) to the end of the final year, added to the balance at repayment; standard fixed-payment amortization over the chosen term. Grace periods, deferment, capitalization rules and RAP are not modeled.
- **Federal figures.** `src/lib/finance/federal.ts` holds the figures read on studentaid.gov on 2026-12-05: Direct Unsubsidized graduate 8.07% with a 1.057% fee (offered as a one-click suggestion, never applied silently), Grad PLUS 9.07%/4.228% (reference only), the professional-student limits ($50,000 a year, $200,000 aggregate, $257,500 lifetime), the Tiered Standard Plan maximum terms, the RAP/Tiered Standard rule, and the 2026 court orders on the professional-degree definition. `capFlags` flags estimated principal above $50,000 in any year or $200,000 in total.
- **Prefill.** `prefillFromSchool` reads the school's latest **verified** full-time `tuition_costs` row for the chosen residency and the matching year's verified `cost_of_attendance_components`. Report year N = academic year N–(N+1) (`docs/data-sources.md`). The ABA living estimate covers housing, food and personal costs, so it fills Housing and leaves Food & personal blank (stated on the page). Unpublished lines stay blank. `prefill_source` records e.g. "ABA Standard 509, 2025 report (2025-2026, full-time nonresident, living off campus) for …".
- **Conditional scholarships.** When the scenario has a school with a verified `conditional_scholarship_statistics` row, the detail page shows the published counts (received / reduced or eliminated) with year and source, always beside the student's own conditions text, and describes them as group history, never a prediction.
- The existing `/costs` page links to `/finances` (and back); its calculations in `src/lib/costs.ts` are unchanged.

## Bar admission (`/bar-admission`, public) and bar planning (`/bar-planning`, signed in)

- **Catalog.** `src/lib/bar/catalog.ts` lists NCBE's 56 jurisdictions with authority name and URL, MPRE requirement and minimum, and first NextGen UBE administration, all read from `https://www.ncbex.org/jurisdictions/XX` and NCBE's NextGen decisions table on 2026-12-05. UBE status is left `not_verified` for every row (NCBE's "UBE Adopted" table cannot be read as "no portable exam"). Mississippi's NextGen status is `not_verified` (TBA). Four authority URLs differ from NCBE's `http://` links (OK, WV and PR redirected to https; VA's https host had a certificate error, so `https://barexam.virginia.gov/` is used). Each difference is explained in that row's `notes`. On 2026-12-06 all 56 authority URLs were rechecked: 47 answered scripted requests; KS, MD, MA, MS, NH, NM, MP and SC refuse or redirect scripted requests but loaded in a real browser (NH lands on the court's general home page, noted on its row); Palau's still did not load. Palau keeps NCBE's `http://` link, which did not load on 2026-12-05.
- **Publishing.** `npm run data:bar-jurisdictions` (`src/ingest/jobs/bar-jurisdictions.ts`) validates the catalog and upserts `bar_jurisdictions`. Re-running reports 56 unchanged. Rows are never deleted. The NextGen first-administration label has no column, so pages join it from the catalog by code (`src/server/bar.ts`).
- **Pages.** `/bar-admission` has the MPRE overview, the NextGen transition note and the filterable directory (kind, NextGen wave, MPRE). `/bar-admission/[code]` shows only the verified fields and a "Check with <authority>" list for everything else (character and fitness, education, deadlines and fees, exam format, MPRE score validity, transfer and motion).
- **MPRE history.** Stored in `applicant_test_scores` with `test = 'mpre'`, `attempt_kind = 'official'`, `mpre_score` 50–150 (`drizzle/0013_lsat_center.sql`). Actions: `addMpreAttempt` and `deleteMpreAttempt` in `src/server/actions/bar-planning.ts`. A completed attempt needs a score; a scheduled one must not have one.
- **Target jurisdictions.** The page shows, in order of precedence, the selection in the address (`/bar-planning?j=CA,NY`), the student's saved targets, then the preferred states in their profile (`chooseBarTargets` in `src/lib/bar/targets.ts`). "Save as my targets" stores the selection in `applicant_profiles.bar_target_jurisdictions` (`drizzle/0022_bar_targets.sql`) through `saveBarTargets` in `src/server/actions/bar-planning.ts`; unknown codes are dropped, more than 12 is refused (also by a database check), and an empty list clears them.

## Interview preparation (`/interviews`, signed in)

- **Bank.** `src/lib/interviews/bank.ts` has 41 original prompts across the eight schema categories, each with short guidance. They are never attributed to a school, and `validateInterviewBank` rejects school names and attribution phrases. `npm run data:interview-questions` upserts by slug and retires questions removed from the bank without deleting them.
- **Answers.** `user_interview_answers` is private (RLS). Actions in `src/server/actions/interviews.ts`: `saveInterviewAnswer` (one answer per question per application, with the general answer having no application; custom questions create new rows), `markInterviewPracticed` and `markQuestionPracticed` (practice_count + 1, last_practiced_at = now, not_started/drafting becomes practiced), `deleteInterviewAnswer`. Routes: `/interviews` (filters, progress, custom questions), `/interviews/q/[slug]`, `/interviews/a/[id]`.
- The page links to `/advisor`, labelled "AI-generated practice", with a note that generated questions are not used by any school.

## Tests

```bash
npx vitest run --project unit tests/unit/finance.test.ts tests/unit/bar.test.ts tests/unit/bar-targets.test.ts tests/unit/interviews.test.ts
env -u DATABASE_URL TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_planning \
  npx vitest run --project integration tests/integration/planning.test.ts
```
