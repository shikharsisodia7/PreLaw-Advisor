# Data sources & semantics

PreLaw Advisor publishes only data from official sources. Every stored fact records where it came from and which year it describes.

## Sources

| Source                                                                   | Used for                                                                                                                                                                                                                                                                                   | Access                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| ABA Required Disclosures API (`backend.abarequireddisclosures.org/api/`) | Standard 509 compilations (admissions, enrollment, tuition, cost of attendance, scholarships, conditional scholarships, attrition, transfers, faculty, curriculum), Employment Outcomes, Bar Passage Outcomes, and the individual 509 PDFs (school address, phone, website, approval year) | Public JSON/XLSX/PDF endpoints, polite rate limits                                                                                     |
| ABA Council "ABA-approved law schools" list (`americanbar.org`)          | Approval status: approved, provisional (`+`), probation (`*`), teach-out (`**`)                                                                                                                                                                                                            | Public HTML. Served behind a bot challenge, so the CLI uses installed Chrome via Playwright, or a saved copy with `--council-html-dir` |
| Each school's official admissions pages                                  | Current-cycle requirements, deadlines, essay prompts, test policies, recommendation requirements                                                                                                                                                                                           | Crawled with robots.txt compliance. Every finding goes to admin review                                                                 |

| Each school's official program pages | Clinics, certificates, concentrations, centers, journals, externships, joint degrees and other degrees | Crawled on the school's own site only, with robots.txt compliance. Every finding goes to admin review |
| NCES CIP 2020 (`nces.ed.gov/ipeds/cipcode`) | Undergraduate fields of study: codes and titles | Public CSV from a U.S. government site |
| LSAC "Fields of Law", ABA section pages, USPTO | Reference reading for PreLaw Advisor's own descriptions of areas of law. Cited per area in `practice_area_sources`. No text is copied | Public pages, read by a person. Not crawled in bulk |

**Not used:** LSAC data (no scraping, no copying of datasets), commercial rankings or admissions summaries, forums, or self-reported applicant data. 7Sage (https://7sage.com) is a reference for product ideas only: its terms prohibit copying, reproducing or republishing its material without written permission, so none of its data, text or design is used. Its law-school figures come from the same ABA disclosures that PreLaw Advisor imports directly. AccessLex is linked as a resource; its scholarship databank is not copied.

Official ABA pages for readers: Standard 509 reports https://www.abarequireddisclosures.org/requiredDisclosure, employment https://www.abarequireddisclosures.org/employmentOutcomes, bar passage https://www.abarequireddisclosures.org/barPassageOutcomes.

## Areas of law, programs and majors

- The area catalog is an original taxonomy. It is not a ranking, and areas overlap.
- A school is connected to an area only through a verified program on its own site that names the area. A keyword match creates a review candidate and nothing else.
- The ABA approves J.D. programs. It does not approve or accredit other degrees. A school offering an LL.M. or a master's degree has the ABA's acquiescence, and the site says so in those words.
- A major is a record of what an applicant studied. It is never used to predict or score anything.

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

## World law schools (Wikidata)

- **What:** law schools, faculties of law and faculties of canon law worldwide, from Wikidata (CC0): name, country, city where stated, official website, founding year and parent institution. Stored in `world_law_schools` with the Wikidata record as the source of each row.
- **What it is not:** a statement of accreditation, quality or admissions. Coverage is community-maintained and uneven by country, so a missing school is not evidence that it does not exist. In the United States, entries not on the ABA Council's list are labeled as such, and nothing else is claimed about them.
- **Admissions facts:** stored in `world_school_facts` only when a reviewer has read the school's own page and recorded the sentence that states the fact. A school without facts shows "Not recorded". Nothing is filled in from another school, a country default or memory.
- **Refresh:** `npm run data:world-schools`. Rows are upserted by Wikidata id and never deleted; `last_seen_at` shows when a school was last present in the source.
