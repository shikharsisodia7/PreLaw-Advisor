# Data sources & semantics

PreLaw Advisor publishes only data from official sources. Every stored fact records where it came from and which year it describes.

## Sources

| Source                                                                   | Used for                                                                                                                                                                                                                                                                                   | Access                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| ABA Required Disclosures API (`backend.abarequireddisclosures.org/api/`) | Standard 509 compilations (admissions, enrollment, tuition, cost of attendance, scholarships, conditional scholarships, attrition, transfers, faculty, curriculum), Employment Outcomes, Bar Passage Outcomes, and the individual 509 PDFs (school address, phone, website, approval year) | Public JSON/XLSX/PDF endpoints, polite rate limits                                                                                     |
| ABA Council "ABA-approved law schools" list (`americanbar.org`)          | Approval status: approved, provisional (`+`), probation (`*`), teach-out (`**`)                                                                                                                                                                                                            | Public HTML. Served behind a bot challenge, so the CLI uses installed Chrome via Playwright, or a saved copy with `--council-html-dir` |
| Each school's official admissions pages                                  | Current-cycle requirements, deadlines, essay prompts, test policies, recommendation requirements                                                                                                                                                                                           | Crawled with robots.txt compliance. Every finding goes to admin review                                                                 |

**Not used:** LSAC (no bulk scraping), commercial rankings, forums, or self-reported applicant data.

## Report-year semantics

| Dataset                       | "Report year" N means                                       | Shown to users as                       |
| ----------------------------- | ----------------------------------------------------------- | --------------------------------------- |
| Standard 509                  | Entering class of fall N; tuition for academic year N–(N+1) | "Fall N entering class"                 |
| Employment Outcomes           | Graduating class of N, measured ~10 months after graduation | "Class of N"                            |
| Bar Passage (first-time)      | Graduates of N−1 taking the bar for the first time          | "N−1 graduates"                         |
| Bar Passage (ultimate)        | Graduates of N−3, within two years of graduation            | "N−3 graduates"                         |
| 509 application deadline text | The application cycle N–(N+1)                               | Prior-cycle reference, clearly labelled |

The current admissions cycle runs Aug 1 – Jul 31 (`src/lib/cycles.ts`). Requirements from a previous cycle are shown as historical, never as current.

## Display rules

- A missing value renders as **"Not reported"**, never 0 or a blank that looks like 0.
- Every figure shows a source citation (source name, URL, report year, retrieval time) via `SourceCitation`.
- Only `verified` rows are shown publicly. `pending_review` and `unverified` data stays out of public pages.
- Percentile positioning is descriptive ("at or above the median") and never a probability.
- Comparison never declares a winner, and nothing is ranked.

## Coverage

`npm run data:coverage` writes [coverage/COVERAGE.md](coverage/COVERAGE.md) and `coverage/coverage.json`. The report states per-dimension coverage honestly, including dimensions that are waiting on human review.
