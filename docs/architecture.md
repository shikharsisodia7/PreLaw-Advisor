# Architecture

```
            ┌──────────────────────── Next.js 16 (App Router, Node runtime) ───────────────────────┐
 browser ──►│ proxy.ts (optimistic auth redirect, x-pathname)                                      │
            │ Server Components (pages) ── src/server/* loaders ─┐                                  │
            │ Server Actions (src/server/actions/*) ─────────────┼─► withUserScope(userId) ──► RLS  │
            │ Route handlers (/api/auth, /api/documents, /api/deadlines/calendar)                  │
            └─────────────────────────────────────────────────────┼────────────────────────────────┘
                                                                  ▼
                                                   PostgreSQL (Drizzle ORM, SQL migrations)
                                                                  ▲
            ┌───────────── CLI (scripts/data/cli.ts, tsx) ─────────┴─────────────┐
            │ src/ingest/jobs/* → politeFetch (robots, backoff) → parsers →      │
            │ applyRecord (change detection, revisions, candidate changes)       │
            └────────────────────────────────────────────────────────────────────┘
```

## Layers

| Path             | Responsibility                                                                                                                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app`        | Routes. `(auth)`, `(info)`, `(workspace)` (signed-in), `admin`, `schools`, `areas-of-law`, `degrees`, `undergraduate-majors`, `planner`, `compare`, `api`.                                                                                                     |
| `src/components` | UI primitives (`ui`), data display with provenance (`data`), layout, school tabs, workspace widgets.                                                                                                                                                           |
| `src/server`     | Server-only loaders (`directory.ts`, `school.ts`, `workspace-queries.ts`, `checklist.ts`, `costs.ts`) and Server Actions. Every action validates input with Zod and runs inside `withUserScope`. Admin actions call `assertAdmin` and write `admin_audit_log`. |
| `src/lib`        | Pure domain logic: positioning (percentile bands, no probabilities), costs, date-only deadlines, cycles, deterministic search parsing, iCalendar, safe redirects, storage, rate limiting. Unit tested.                                                         |
| `src/db/schema`  | Drizzle schema: auth, provenance, schools + fact tables, admissions, workspace.                                                                                                                                                                                |
| `src/ingest`     | Fetching, parsing, validation and the change-detecting store. Used only by the CLI.                                                                                                                                                                            |
| `drizzle/`       | SQL migrations, including RLS policies and the `school_directory` view.                                                                                                                                                                                        |

## Key decisions

- **Provenance on every fact.** Each fact row carries `source_id`, `source_url`, `retrieved_at`, `report_year` and a `verification_status`. The UI renders only `verified` values, each with a source citation. See [data-sources.md](data-sources.md).
- **Multi-year history, never overwritten.** Facts are keyed by (school, report year[, category]). Changed values create a `record_revisions` row, and prior years stay queryable and selectable in the UI.
- **Human review for anything uncertain.** Records that fail validation, fields protected by a manual override, and all crawled current-cycle requirements become `candidate_changes` for the admin queue. They are never silently published.
- **Authorization in depth.** `proxy.ts` only redirects visitors with no cookie. Every page, action and route handler re-checks the session. Private tables are protected by Postgres RLS, so a query that forgets a `WHERE user_id = …` still returns nothing. See [security.md](security.md).
- **Server-rendered, form-first UI.** Most mutations are `<form action={serverAction}>` with redirect + flash messages, so they work without client JavaScript. Client components are limited to interactive widgets (essay editor autosave, compare tray, cost calculator, uploader, advisor chat, theme).
- **Date-only deadlines.** Deadlines are `date` columns with an optional published time and IANA zone. They are never converted through UTC, and the calendar export uses all-day `VALUE=DATE` events.
- **Taxonomies are data with evidence.** Areas of law, program types and fields of study are catalog tables. A school is linked to an area only through `school_practice_area_evidence`, which exposes verified links to verified programs. Areas of interest (what kind of law) and career settings (where you work) are separate on a profile.
- **Explained absence.** `school_coverage_states` records why a value is missing. Pages and the coverage report distinguish a value that does not exist from one that could not be retrieved.
- **Design system.** A Common App-style application platform look: `src/components/editorial/*` composes pages from full-width fields (gradient hero, lime steps, lavender panes) with bold geometric-sans type and pill buttons. Tokens and the `field-hero`, `pill-*` and `card-gradient` utilities live in `src/app/globals.css`. The palette and artwork are original and no institution's marks are used.
- **No rankings, no predictions.** Comparison is side-by-side with no winner. Positioning is descriptive, against published percentiles only.

## Feature modules (2026-12)

Each feature keeps pure logic in `src/lib/<feature>/` (unit tested), database reads in `src/server/<feature>.ts`, mutations in `src/server/actions/<feature>.ts` and pages under `src/app/`. Public reference data (careers, bar jurisdictions, interview questions, opportunity registry seed) is published by ingestion jobs (`npm run data:<job>`) through `applyRecord`, so it carries provenance and review like school data.

| Feature               | Pages                                                                                                | Doc                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| LSAT Center           | `/lsat/**` (signed in), `/lsat-guide`                                                                | [lsat-center.md](lsat-center.md)             |
| Legal Career Explorer | `/careers`, `/careers/[slug]`, `/careers/compare`, `/careers/pathways`, `/degrees`                   | [careers.md](careers.md)                     |
| Experience Finder     | `/experience/**`, `/saved-opportunities`, `/admin/opportunities/**`, `/admin/opportunity-sources/**` | [experience-finder.md](experience-finder.md) |
| Advisor Center        | `/advising/**`, `/advisor-portal/**`, `/admin/advisors`                                              | [advisor-center.md](advisor-center.md)       |
| Planning              | `/finances/**`, `/bar-admission/**`, `/bar-planning`, `/interviews/**`                               | [planning.md](planning.md)                   |

Navigation lives in `src/components/layout/nav-data.ts`: four public groups and the grouped workspace sidebar (`WORKSPACE_GROUPS`). Signed-in routes are also listed in `PROTECTED` in `src/proxy.ts` for the early redirect; every page still checks the session itself.

## Security notes (2026-09)

- Every `src/app/admin/**/page.tsx` calls `requireAdminPage()` itself; `proxy.ts` is only an optimistic redirect.
- Post-sign-in redirects go through `safeRedirect` (same-origin paths only).
- Client IP for rate limits comes from `src/lib/client-ip.ts` (trusted platform header first). `/api/quick-search` and `?q` search are rate limited; uploads have per-user quotas and a zip-inflate cap.
- Content-Security-Policy is set per request in `src/proxy.ts` with a fresh nonce (scripts need the nonce; `strict-dynamic`). The root layout reads `x-nonce`, which makes every page render per request. Styles keep `unsafe-inline` because React writes style attributes.

## World law schools

`world_law_schools` comes from Wikidata (CC0) and only says a school exists and where. A row links to the ABA directory by website host, then by an unambiguous name match (`src/lib/world/match.ts`, including a short hand-checked alias list). Unlinked US rows are described as "not matched to the ABA list", never as "unaccredited". Admissions facts (`world_school_facts`) exist only where a reviewer recorded a sentence from the school's own page.
