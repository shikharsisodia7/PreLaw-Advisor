# Design system — application-portal edition (2026-12)

PreLaw Advisor is designed as an established university **application portal**. The structure
follows the patterns applicants already know from shared college application portals; the
identity is an original one inspired by Santa Clara University's published palette. We borrow
interaction patterns only: no other portal's logo, artwork, wording or code.

The product invariants in `CLAUDE.md` still apply in full (no fabricated data, "Not reported" for
missing values, no rankings or admission predictions, independent branding with the verbatim
footer disclaimer, private data only through `withUserScope`).

## Structure

| Pattern                                                                                                 | Where                              | Component                                                                  |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| Utility bar (audience links, search, account) over a white journey bar                                  | every page                         | `site-header.tsx`, `header-shell.tsx`, `desktop-nav.tsx`, `mobile-nav.tsx` |
| Journey navigation: five disclosure menus (About, Explore, Prepare, Apply, Pay) plus "Find law schools" | every page, ≥1280 px; a menu below | `NAV_GROUPS`, `DIRECTORY_LINK`, `UTILITY_GROUPS` in `nav-data.ts`          |
| Site search combobox (schools, areas of law, careers, pages; list from 2 characters; ⌘K / Ctrl+K)       | header                             | `site-search.tsx`, `command-palette.tsx`, `/api/quick-search`              |
| Photo hero, four-stage journey panel, editorial rows                                                    | home page                          | `app/page.tsx`, `components/home/*`                                        |
| Six-column footer with the verbatim disclaimer                                                          | every page                         | `site-footer.tsx`                                                          |
| Portal tab bar, one tab per stage of the journey                                                        | signed-in workspace                | `PortalTabs` in `components/workspace/workspace-nav.tsx`                   |
| Section sidebar with completion marks and counts                                                        | workspace (not the dashboard)      | `WorkspaceFrame` / `SectionSidebar`                                        |
| Per-school sub-navigation (sections of one application)                                                 | `/applications/[id]`               | `APPLICATION_ANCHORS` (ids on the page)                                    |
| Masthead band opening every research page (`tone`: red, slate or sand)                                  | public pages                       | `PageMasthead` (`field-hero masthead`)                                     |
| White panels on a light gray field                                                                      | dashboard, application record      | `Panel` in `components/ui/panel.tsx`                                       |

Sections and tabs are defined once in `WORKSPACE_GROUPS` (`components/layout/nav-data.ts`).
Sidebar marks and counts come from `workspaceProgress()` (`server/workspace-progress.ts`) and
reflect only what the student entered.

## Tokens (see `src/app/globals.css`)

- Color roles: `bg`, `surface`, `surface-muted`, `band` (light gray field), `fg`, `fg-muted`,
  `border`, `border-strong`, `primary` (Santa Clara Red), `primary-strong` (Bronco Red),
  `primary-soft`, `success`/`warning`/`danger`/`info` (+ `-soft`), `utility` / `on-utility` /
  `utility-border` (header bar), `slate-field` / `sand-field` (+ `on-` and accent: alternate
  masthead and section bands), `footer` / `footer-strip`, `hero-scrim` (keeps hero text at AA over
  any photo). Never hard-code a color in a component; dark mode is defined on the same tokens.
- Type: one family (Figtree) at weights 400–800. Headings are bold sans: `t-h1` (page titles on
  bands), `t-h2` (workspace page titles), `t-h3`, `t-label` (field and group labels, sentence case), `t-meta`.
  `font-serif` now resolves to the same sans; do not add serif faces.
- Shape: pill buttons (`rounded-full`), 6px controls, 8px panels and tables, 1px borders.
  No gradients, no glass, no large radii, no decorative icons, no emoji.

## Components to use

- Buttons: `Button` / `ButtonLink` (`primary` red pill, `secondary` outlined pill, `ghost`,
  `danger`, `link`). One primary action per view.
- Forms: `Field` + `Input` / `Select` / `Textarea` / `Checkbox` (`components/ui/form.tsx`);
  raw controls may reuse `controlClass`. Required fields carry an asterisk.
- Status: `Badge` with `toneForStatus()`; `CompletionMark` (complete / started / not started,
  with screen-reader text); `ProgressBar` (role=progressbar with a label).
- Layout: `WorkspaceHeader` + `WorkspaceSection` on workspace pages; `Panel` for grouped
  content on dashboards and records; `DataTable`/`Th`/`Td`/`TdNum` for anything tabular;
  `FactList` for label/value pairs; `EmptyState` for empty lists (say what to do next).
- Public pages: `PageMasthead` (red band; `meta` is a plain line under the title for the kind of
  record, such as a city or a sponsor type), `Band`, `SectionIntro`, `ArrowLink` (an underlined
  text link, no arrow), `Prose`.

## Photographs

Photographs are Unsplash License images stored in `src/assets/photos/`, each credited in
`credits.ts` and listed on `/about#photographs`. No photographs of real institutions' marks, no
images that imply a particular school endorses the site, and no unlicensed images. Text over a photo
always sits on `hero-scrim` and was checked for AA contrast in light and dark modes.

## Rules of thumb

Template habits to leave out. These make a page read as generated rather than designed, and the
2026-12 cleanup removed them:

- No kicker or eyebrow label above a heading. The heading says what the section is. When the
  label carried a fact (a city, a record type, the application cycle), it goes under the title as
  a plain line instead.
- No spaced-out capitals for labels or navigation. Labels are sentence case at 13px or larger.
  Calendar day names and the printed résumé keep capitals because that is their convention.
- No colored bar down one side of a box. A note that needs a box gets a full border and a tint;
  a note that doesn't needs no box. Left rules stay only for quotations from a source and the
  on-this-page rail.
- No arrow on routine links. Arrows mark a change from one value to another ("Draft → Submitted").
- No decorative short rules under headings, and no "big number, small label" stat strips. A count
  goes in a sentence.

- Tables and structured lists before cards. A panel holds one subject.
- Every link and button leads somewhere real; no placeholders.
- Status is carried by text and an icon, never color alone. Visible focus everywhere.
- Mobile: the tab bar scrolls sideways, the sidebar folds into a disclosure, tables scroll
  inside their wrapper. The page itself never scrolls horizontally.

## Visual QA

With a local dev server running (`env -u DATABASE_URL npx next dev -p 3120`, or any free port):

```bash
env -u DATABASE_URL npx tsx scripts/dev/shoot.ts http://localhost:3120 .data/shoot 1440,390 /dashboard public:/schools
```

It signs in a throwaway local account and writes full-page screenshots (and flags overflow).
