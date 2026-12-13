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
| `/lsat/gre`         | GRE history: official Verbal, Quant and Analytical Writing as entered, a Verbal/Quant trend chart with its data table, and saved schools' published GRE percentiles.                      |
| `/lsat/report`      | Printable history (print CSS hides everything but the report).                                                                                                                            |
| `/api/lsat/export`  | CSV download of the signed-in student's attempts, one row per section.                                                                                                                    |
| `/lsat-guide`       | Public guide summarized from LSAC pages, each statement linked to its source.                                                                                                             |

## Code

- `src/lib/lsat/` — pure logic, unit tested: `taxonomy.ts` (labels, original question categories and
  mistake types), `dates.ts` (date-only arithmetic on `YYYY-MM-DD` strings, never `Date`/UTC),
  `stats.ts`, `study.ts`, `validation.ts`, `official.ts`, `csv.ts`, `schools.ts`, `chart.ts`, `form.ts`,
  `gre.ts` (GRE history and per-measure comparison), `jd-next.ts` (the JD-Next scale and its source).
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
- **Other admissions tests stay apart.** The GRE and JD-Next are stored in `applicant_test_scores`
  as official-only rows (`test_non_lsat_official`) and are added on the profile. `/lsat/scores`
  lists them under "Other admissions tests", one table per test; they never enter LSAT attempts,
  statistics, charts, `highestOfficialLsat()` or `/lsat/schools`. Nothing converts a GRE or JD-Next
  score to an LSAT score. The MPRE is not an admissions test (`ADMISSIONS_TESTS` in
  `src/lib/lsat/official.ts`) and appears only under Bar planning.
- **JD-Next scale.** JD-Next reports "a scaled score (400–1,000 in 10-point increments), with
  1,000 as the highest"
  ([JD-Next: Test Format and Scoring](https://jdnext.org/explore-jd-next/admissions-test/test-format-and-scoring/),
  read 2026-12-12). `src/lib/lsat/jd-next.ts` holds the scale with its source, the profile action
  validates against it, and the `jd_next_range` CHECK (migration 0037) enforces it in the database.
- **GRE history** (`/lsat/gre`, `src/lib/lsat/gre.ts`) uses official, completed GRE rows. The chart
  plots Verbal and Quantitative (both 130–170); Analytical Writing (0–6) is in the table, not on the
  same axis. The comparison places the latest GRE, measure by measure, among each saved school's
  latest verified ABA 509 GRE percentiles (whole entering class). ABA 509 data does carry GRE
  percentiles (`admissions_statistics.gre_*`), but only for the schools that reported them: in the
  local copy of production data, 11 to 23 schools per report year from 2020 to 2025 and none
  before 2020. A school without figures shows "Not reported", which says nothing about whether it
  accepts the GRE.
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
npx vitest run --project unit tests/unit/lsat.test.ts tests/unit/other-tests.test.ts
env -u DATABASE_URL TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_lsat \
  npx vitest run --project integration tests/integration/lsat.test.ts tests/integration/other-tests.test.ts
```

`other-tests.test.ts` covers JD-Next (profile action, off-scale and practice rows refused by the
database, kept out of LSAT loaders, visible to an advisor only under the `lsat` scope) and GRE
history (ordering, latest-year school percentiles, "Not reported" schools, per-student scoping).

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
