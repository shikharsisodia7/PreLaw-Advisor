# LSAT Center

The signed-in LSAT workspace under `/lsat`, and the public `/lsat-guide`. Students type in every
score themselves. Nothing is imported from LSAC, nothing is predicted, and no LSAT question text is
stored.

## Routes

| Route               | What it does                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/lsat`             | Overview: latest and highest score per kind, target gap, scheduled test, next sessions, recurring journal errors.                                                                         |
| `/lsat/scores`      | Every attempt with filters (kind, format, status, date range) and sort by date. Add form.                                                                                                 |
| `/lsat/scores/[id]` | Edit or delete one attempt; add, edit and delete section results.                                                                                                                         |
| `/lsat/analytics`   | GET date range (`range=90\|180\|365` or `from`/`to`). Per-kind statistics, score history, practice progression, section accuracy, timed vs untimed, weekly minutes, practice vs official. |
| `/lsat/target`      | Target score, test date, baseline, weekly hours, preferred days, priorities.                                                                                                              |
| `/lsat/study`       | Plans and sessions. `view=week\|month` and `date=YYYY-MM-DD` (the week or month containing it). Complete, miss, skip, reschedule, delete.                                                 |
| `/lsat/journal`     | Wrong-answer journal with filters and search, recurring-pattern summary, reviewed flag and review date.                                                                                   |
| `/lsat/schools`     | Latest and highest **official** score beside each saved school's published 25th/50th/75th LSAT.                                                                                           |
| `/lsat/report`      | Printable history (print CSS hides everything but the report).                                                                                                                            |
| `/api/lsat/export`  | CSV download of the signed-in student's attempts, one row per section.                                                                                                                    |
| `/lsat-guide`       | Public guide summarized from LSAC pages, each statement linked to its source.                                                                                                             |

## Code

- `src/lib/lsat/` — pure logic, unit tested: `taxonomy.ts` (labels, original question categories and
  mistake types), `dates.ts` (date-only arithmetic on `YYYY-MM-DD` strings, never `Date`/UTC),
  `stats.ts`, `study.ts`, `validation.ts`, `official.ts`, `csv.ts`, `schools.ts`, `chart.ts`, `form.ts`.
- `src/server/lsat.ts` — loaders. Every private read goes through `withUserScope`.
- `src/server/actions/lsat.ts` — server actions. Each resolves the session, validates with Zod, re-checks
  the business rules and returns `ActionResult`.
- `src/components/lsat/*`, `src/components/data/line-chart.tsx` — UI and an accessible SVG line chart
  (`role="img"`, title and description, a data table under every chart, shape and dash as well as color).

## Rules the code enforces

- **Kinds stay apart.** Official, practice, diagnostic and simulated attempts are summarized separately and
  never averaged together. Statistics count only completed attempts with a score.
- **Only official, completed LSAT attempts count as "your LSAT"** anywhere outside the practice views:
  `highestOfficialLsat()` in `src/lib/lsat/official.ts` is used by `userContextForSchool`
  (`src/server/school.ts`), the advisor's "your data" record (`src/server/actions/advisor.ts`) and
  `/lsat/schools`. Scores added on the profile are stored as official attempts.
- **Format follows the date for official attempts.** Analytical Reasoning was last given in June 2024, so
  an official attempt dated 2024-07-01 or later is the current format and one before it is the earlier
  format. Practice attempts may use either. Analytical Reasoning sections are allowed only on
  earlier-format attempts; the current format allows four section positions and at most one unscored
  section. An attempt's format cannot change while it has sections the new format does not allow.
- **Scores only on completed attempts.** A scheduled attempt has no score and may be in the future; a
  completed one may not.
- **Volatility** (sample standard deviation) is shown only with at least three scored attempts of a kind.
  **Practice vs official** compares each official score with the mean of practice scores in the 60 days
  before it, as a description.
- **Schools** are positioned with `positionAgainst` against published percentiles; missing figures render
  "Not reported". No probabilities, no safe/target/reach, no rankings.
- **No question text.** Journal entries use the student's own words. The action refuses text that looks
  like pasted answer choices (three or more distinct `(A)`–`(E)` markers).
- **CSV export** is `no-store`, `attachment`, and prefixes any cell that starts with `=`, `+`, `-`, `@`,
  tab or carriage return with an apostrophe.

## Database

Tables: `applicant_test_scores` (attempts), `lsat_section_results`, `lsat_targets`, `lsat_study_plans`,
`lsat_study_sessions`, `lsat_journal_entries` (migration `0013_lsat_center.sql`); `saved_schools` and the
`school_directory` view for comparisons.

`0021_lsat_session_policy.sql` replaces the `lsat_study_sessions` owner policy from 0013. The old
`WITH CHECK` read `lsat_study_sessions` inside its own policy, which Postgres rejects with
"infinite recursion detected in policy" (42P17), so no session could be saved through RLS. The
rescheduled-from check now calls `app_owns_lsat_session(uuid)`, a `SECURITY DEFINER` helper that only
answers whether a session id belongs to the current user.

## Tests

```bash
npx vitest run --project unit tests/unit/lsat.test.ts
env -u DATABASE_URL TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_lsat \
  npx vitest run --project integration tests/integration/lsat.test.ts
```

The integration suite covers attempt history and ordering, kind separation, attempt and section
validation, edit and delete, study sessions (complete, miss, reschedule), the journal (filters, literal
`%` search, review), ownership (a second student cannot read, change, delete or link to the first
student's rows, including inserting a section against another student's attempt directly under RLS),
CSV export scoping and escaping, school comparison math, and that `userContextForSchool` and the advisor
ignore practice, cancelled and scheduled attempts.

## Updating the public guide

`src/app/lsat-guide/page.tsx` states only what LSAC's linked pages say. When LSAC changes a policy, fee
or date, update the text, the `DATES` table and `RETRIEVED` together. LSAC fees (LSAT registration,
CAS, Law School Report) live in `src/lib/lsac-fees.ts`, each with its source URL and the date it was
read; the guide and the `/costs` "Application costs" panel read them from there.
