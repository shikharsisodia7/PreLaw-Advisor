# PreLaw Advisor

[![CI](https://github.com/shikharsisodia7/PreLaw-Advisor/actions/workflows/ci.yml/badge.svg)](https://github.com/shikharsisodia7/PreLaw-Advisor/actions/workflows/ci.yml) [![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=shikharsisodia7_PreLaw-Advisor&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=shikharsisodia7_PreLaw-Advisor)

**A free website that helps pre-law students research law schools and legal careers, prepare for the LSAT, find verified legal experience, plan costs and organize their applications, using only official data.**

Live site: **https://prelaw-advisor.vercel.app**

PreLaw Advisor is an independent educational planning tool and is not affiliated with, endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC, or any law school.

---

## What you can do with it

| If you are a…        | You can…                                                                                                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Student**          | Search all ~200 ABA-approved law schools on a map or a list. Filter by state, LSAT/GPA, tuition, bar passage, jobs, area of law (for example tax or intellectual property), clinics and joint degrees. Compare up to four schools side by side.                                                            |
|                      | Open any school to see admissions numbers, costs and scholarships, job outcomes, bar passage, clinics and programs, deadlines and requirements. Every number links to where it came from.                                                                                                                  |
|                      | Make a free account to track your own applications, essays, recommenders, documents and deadlines. That data is private to you.                                                                                                                                                                            |
|                      | **LSAT Center:** log official, practice and diagnostic tests separately; section results, score trend, a wrong-answer journal (your own notes, never LSAT question text), a study planner, a target score and a comparison against your saved schools' published percentiles. Export your own data as CSV. |
|                      | **Legal Career Explorer:** 84 roles in and around law, which need a J.D. or a law license, and official BLS pay and outlook figures where an official source publishes them.                                                                                                                               |
|                      | **Experience Finder:** internships, research and volunteer roles. Only listings a reviewer has verified against the official page are published.                                                                                                                                                           |
|                      | **Scholarship Finder:** outside scholarships from the provider's own page, with eligibility, amount and deadline as published; save the ones you want and they join your calendar and reminders. Listings are public only after a reviewer has read the provider's page.                                   |
|                      | **Resource Library:** about 190 official guides (federal student aid, LSAC, ABA, NCBE, bar admission authorities, university pre-law offices), searchable by topic and reader, with a link check on each. Bookmark the ones you need.                                                                      |
|                      | **Financial planning, bar admission and interviews:** cost scenarios with federal loan rates as labeled, editable defaults; every U.S. bar jurisdiction's admitting authority and MPRE rule (from NCBE); an interview question bank with private practice answers.                                         |
|                      | **Human advisors:** connect with a prelaw advisor and choose exactly what they can see, item by item. Nothing is shared by default, and you can revoke access at any time.                                                                                                                                 |
|                      | Click **Report an issue** (bottom of every page, and on every school section) if something looks wrong.                                                                                                                                                                                                    |
| **Prelaw advisor**   | In the advisor portal (`/advisor-portal`): see only what each student has shared with you, keep notes, schedule appointments, run events, publish resources and view aggregate reports where any group smaller than 5 students is hidden.                                                                  |
| **Admin / reviewer** | Review reported issues, approve or reject data changes, see what data is complete or missing, manage the data-source registry and advisors, and queue data refreshes, all from `/admin`. Data reviewers can verify opportunity listings; only admins publish them.                                         |

What it will **never** do: rank schools, predict your chances of admission, or make up a number. If a figure isn't published, the site says "Not reported".

---

## Where the data comes from

| Data                                                                      | Official source                                                                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Admissions numbers, tuition, scholarships, enrollment, faculty, attrition | ABA Standard 509 reports — https://www.abarequireddisclosures.org/requiredDisclosure                                      |
| Employment outcomes                                                       | ABA Employment Outcomes — https://www.abarequireddisclosures.org/employmentOutcomes                                       |
| Bar passage                                                               | ABA Bar Passage Outcomes — https://www.abarequireddisclosures.org/barPassageOutcomes                                      |
| Which schools are approved, provisional or in teach-out                   | ABA list of approved law schools — https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools/ |
| Deadlines, requirements, clinics, certificates, joint degrees             | Each law school's own website, checked by a person before it is shown                                                     |
| LSAT format and policies                                                  | LSAC's public pages, entered by hand and linked (no LSAC account data is ever read)                                       |
| Bar admission authorities, MPRE minimums, NextGen dates                   | National Conference of Bar Examiners (NCBE) and each jurisdiction's admitting authority                                   |
| Legal career pay and outlook                                              | U.S. Bureau of Labor Statistics (Occupational Outlook Handbook, O*NET for the same SOC code)                              |
| Federal loan rates, fees and limits                                       | Federal Student Aid (studentaid.gov)                                                                                      |
| Experience listings                                                       | Each employer's official page, verified by a reviewer before publication                                                  |

The site does not copy data from LSAC, 7Sage, US News or any other commercial site.

---

## Run it on your own computer (step by step)

You don't need to know how any of this works. Follow the steps in order and copy-paste each command.

### 1. Install three free programs (one time only)

1. **Node.js** version 22 or newer: https://nodejs.org (pick the "LTS" download, click through the installer).
2. **Docker Desktop**: https://www.docker.com/products/docker-desktop (it runs the database). Open it once after installing and wait until it says it is running.
3. **Git**: https://git-scm.com/downloads

To check they worked, open a terminal (Mac: the **Terminal** app; Windows: **Git Bash**, which Git installed) and run:

```bash
node --version     # should print v22 or higher
docker --version
git --version
```

### 2. Download the code

```bash
git clone https://github.com/shikharsisodia7/PreLaw-Advisor.git
cd PreLaw-Advisor
npm ci
```

`npm ci` downloads the libraries the project uses. It takes a minute or two.

### 3. Start the database

```bash
docker run -d --name prelaw-pg -p 55432:5432 \
  -e POSTGRES_USER=prelaw -e POSTGRES_PASSWORD=prelaw -e POSTGRES_DB=prelaw postgres:17
```

This starts a private database on your computer. Next time you only need `docker start prelaw-pg`.

### 4. Create your settings file

```bash
cp .env.example .env.local
```

Open `.env.local` in any text editor and set `BETTER_AUTH_SECRET` to a long random string. You can make one with:

```bash
openssl rand -base64 32
```

Leave everything else as it is for now.

### 5. Set up the database and load the official data

```bash
npm run db:migrate          # creates the tables (a few seconds)
npm run data:refresh        # downloads the latest ABA data (about 5–10 minutes)
npm run data:practice-areas # loads the list of areas of law (seconds)
```

Optional extras (each can take a while because it politely reads many websites):

```bash
npm run data:aba509 -- --years 2017-2025      # older admissions history
npm run data:employment -- --years 2011-2025  # older job outcomes
npm run data:bar -- --years 2018-2026         # older bar results
npm run data:admissions                       # deadlines and requirements (go to review first)
npm run data:programs                         # clinics, certificates, joint degrees (go to review first)
```

### 6. Start the website

```bash
npm run dev
```

Open **http://localhost:3000** in your browser. That's it.

### 7. Make yourself an admin (optional)

Create an account on your local site, then run (with your own email):

```bash
npm run admin:grant -- you@example.com
```

Now `http://localhost:3000/admin` works for you.

---

## Everyday commands

| I want to…                                                 | Run                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Start the site                                             | `npm run dev`                                                                                |
| Get the newest ABA data                                    | `npm run data:refresh`                                                                       |
| Load legal careers, bar jurisdictions, interview questions | `npm run data:careers`, `npm run data:bar-jurisdictions`, `npm run data:interview-questions` |
| Find new opportunity leads (review queue only)             | `npm run data:opportunities -- discover` (and `reverify`)                                    |
| See how complete the data is                               | `npm run data:coverage` (writes `docs/coverage/COVERAGE.md`)                                 |
| Check that every official link still works                 | `npm run data:links`                                                                         |
| Load the Scholarship Finder seed (goes to review first)    | `npm run data:scholarships` (`-- reverify`, `-- expire`)                                     |
| Load the Resource Library and re-check its links           | `npm run data:resources` (`-- check`)                                                        |
| Run data jobs that an admin queued on the site             | `npm run data:queue`                                                                         |
| Run the quick checks before committing                     | `npm run lint && npm run typecheck && npm test`                                              |
| Run the database tests                                     | `npm run test:integration`                                                                   |
| Run the browser tests                                      | `npm run build && npm run test:e2e`                                                          |

Most data commands accept `--school <name>` to work on one school and `--dry-run` to preview without saving. Example: `npm run data:aba509 -- --year 2025 --school santa-clara --dry-run`.

---

## Running a small student pilot

- To limit who can create accounts, set `PILOT_SIGNUP_ALLOWLIST` in `.env.local` (or in Vercel's environment variables), for example `PILOT_SIGNUP_ALLOWLIST="@scu.edu, advisor@example.com"`. Research pages stay public; only sign-up is restricted.
- Students report problems with **Report an issue**. Reports land in **Admin → Issue reports**. A report never changes published data by itself: an admin checks the official source and corrects it through the review queue.
- Advisor feedback (meeting notes, screen-recording transcripts) is tracked in the same queue. See [docs/feedback-workflow.md](docs/feedback-workflow.md).

---

## Something went wrong?

| Problem                                                     | Fix                                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cannot connect to the Docker daemon` / `docker: not found` | Open Docker Desktop and wait until it says it is running, then try again.                                                                               |
| `port is already allocated` when starting the database      | The database is already running. Use `docker start prelaw-pg` instead of `docker run`.                                                                  |
| `ECONNREFUSED 127.0.0.1:55432`                              | The database is stopped. Run `docker start prelaw-pg`.                                                                                                  |
| The site shows no schools                                   | You skipped step 5. Run `npm run db:migrate` and `npm run data:refresh`.                                                                                |
| The site talks to the wrong database                        | Another project exported `DATABASE_URL` in your shell. Start the site with `env -u DATABASE_URL npm run dev`. (Data commands already ignore the shell.) |
| `Port 3000 is in use`                                       | Run `npm run dev -- -p 3001` and open http://localhost:3001.                                                                                            |

---

## How the project is organized

```
src/app/          The pages of the website (one folder per page)
src/components/   Reusable pieces of the pages (tables, charts, buttons)
src/server/       Code that runs on the server: loading data, saving forms
src/ingest/       The data pipeline: downloads official files, reads them, checks them
src/db/schema/    The database tables
drizzle/          Database changes ("migrations"), applied in order
scripts/          Command-line tools (data jobs, admin tools)
tests/            Automated tests (unit, database, browser)
docs/             Detailed documentation
```

Built with Next.js 16, React 19, TypeScript, Tailwind CSS, PostgreSQL (Drizzle ORM, row-level security), Better Auth, Zod, Vitest and Playwright.

## Detailed documentation

- [Architecture](docs/architecture.md): how the pieces fit together
- [Data sources and what each year means](docs/data-sources.md)
- [Data pipeline](docs/ingestion.md): every data job and its options
- [Admin console](docs/admin.md): reviewing changes and reports
- [Advisor feedback workflow](docs/feedback-workflow.md)
- [Pilot readiness and privacy](docs/pilot.md)
- [Database and privacy rules](docs/database.md)
- [Security](docs/security.md)
- [Deploying to Vercel](docs/deployment.md)
- [Current data coverage](docs/coverage/COVERAGE.md)
- [LSAT Center](docs/lsat-center.md)
- [Legal Career Explorer](docs/careers.md)
- [Experience Finder](docs/experience-finder.md)
- [Scholarship Finder](docs/scholarship-finder.md)
- [Resource Library](docs/resource-library.md)
- [Advisor Center and sharing model](docs/advisor-center.md)
- [Financial, bar and interview planning](docs/planning.md)
- [Design system](docs/design-system.md)
- [Project completion audit](docs/project-completion-audit.md): requirement-by-requirement status
- [Institutional handoff](docs/institutional-handoff.md): what an institution would need to take it over

## License

Private repository. All rights reserved.
