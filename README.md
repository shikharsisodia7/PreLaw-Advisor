# PreLaw Advisor

Law-school research, admissions planning and application management for pre-law students.

PreLaw Advisor is an independent educational planning tool and is not affiliated with, endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC, or any law school.

## What it does

- **Directory** of every ABA-approved J.D. program (approved, provisional and teach-out status from the ABA Council list), with filters, deterministic natural-language search, sorting and shareable URL state.
- **School profiles**: overview, admissions (Standard 509), requirements, costs & aid, employment outcomes, bar passage, programs, application info and a sources tab. Every figure links to its official source and shows the report year it describes. Prior years remain selectable.
- **Areas of law**: 85 areas with what the work involves, where lawyers do it and related areas, each with its sources. A school appears under an area only when a verified program on its own site names that area. Areas are never ranked.
- **Degrees and program types**: J.D. formats, joint degrees, post-J.D. and non-J.D. degrees, certificates and clinics, with what ABA approval does and does not cover.
- **Undergraduate majors**: the NCES CIP 2020 list with a searchable selector and a free-text fallback. A major is never treated as an admissions predictor.
- **Comparison** of up to four schools side by side. It never names a "winner".
- **Descriptive positioning**: where your LSAT/GPA falls against a school's published 25th/50th/75th percentiles. There are no admission probabilities.
- **Applicant workspace**: profile and test scores, saved schools with status history, applications with checklists built from verified requirements, essays with versions and reuse across schools, recommenders, private documents (signed URLs), deadlines and calendar export, cost/aid calculator, decisions and scholarship offers.
- **Optional AI advisor** that answers only from PreLaw Advisor's own sourced records and cites them.
- **Admin console**: candidate-change review queue, manual overrides, sources and snapshots, ingestion runs, per-school data health, and an audit log.

## Data

All school data comes from official sources and is stored with provenance: source URL, retrieval time, content hash and report year.

- ABA Standard 509 Information Reports, Employment Outcomes and Bar Passage Outcomes (`abarequireddisclosures.org`).
- The ABA Council list of approved schools (`americanbar.org`).
- Each school's own site for current-cycle requirements and for its programs. Crawled findings enter a review queue and are never published automatically.
- NCES CIP 2020 for fields of study.

The app does not scrape LSAC or commercial rankings, and it does not show rankings. Missing values render as "Not reported", never as zero. Run `npm run data:coverage` for the current coverage report (`docs/coverage/COVERAGE.md`).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · PostgreSQL + Drizzle ORM (row-level security) · Better Auth · Zod · Vitest · Playwright.

## Getting started

```bash
npm ci
cp .env.example .env.local           # set DATABASE_URL and BETTER_AUTH_SECRET
docker run -d --name prelaw-pg -p 55432:5432 \
  -e POSTGRES_USER=prelaw -e POSTGRES_PASSWORD=prelaw -e POSTGRES_DB=prelaw postgres:17
npm run db:migrate
npm run data:refresh                 # schools + latest 509, employment, bar + verify
npm run data:aba509 -- --years 2017-2025   # optional history (also employment 2011-, bar 2018-)
npm run data:admissions              # requirements; crawl findings go to admin review
npm run data:practice-areas          # areas of law and program types
npm run data:majors                  # NCES CIP 2020
npm run data:programs                # school programs; findings go to admin review
npm run data:area-links              # proposes program-to-area links for review
npm run dev
```

Grant yourself the admin role after signing up: `npm run admin:grant -- you@example.com`.

CLI scripts load `.env.local` and **override** variables already set in the shell, so a globally exported `DATABASE_URL` from another project cannot redirect them.

## Scripts

| Command                                       | Purpose                                                                                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`             | Next.js                                                                                                                                       |
| `npm run lint` / `typecheck` / `format:check` | Static checks                                                                                                                                 |
| `npm test`                                    | Unit tests                                                                                                                                    |
| `npm run test:integration`                    | Database integration tests (RLS, IDOR, ingestion engine); needs Postgres                                                                      |
| `npm run test:e2e`                            | Playwright E2E (desktop + mobile) against a production build                                                                                  |
| `npm run db:migrate`                          | Apply SQL migrations in `drizzle/`                                                                                                            |
| `npm run data:<job>`                          | `schools`, `aba509`, `employment`, `bar`, `admissions`, `practice-areas`, `majors`, `programs`, `area-links`, `verify`, `refresh`, `coverage` |
| `npm run audit:deps`                          | Production dependency audit                                                                                                                   |

Data jobs accept flags such as `--year 2025`, `--years 2017-2025`, `--school <code|name>` and `--dry-run`. See [docs/ingestion.md](docs/ingestion.md).

## Documentation

- [Architecture](docs/architecture.md)
- [Data sources & semantics](docs/data-sources.md)
- [Database & RLS](docs/database.md)
- [Ingestion pipeline](docs/ingestion.md)
- [Admin console](docs/admin.md)
- [Security](docs/security.md)
- [Deployment](docs/deployment.md)
- [Coverage report](docs/coverage/COVERAGE.md)

## License

Private repository. All rights reserved.
