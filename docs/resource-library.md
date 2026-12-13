# Resource Library

`/resources` is a catalog of official resources from outside PreLaw Advisor: federal student aid, LSAC,
the ABA, NCBE, bar admission authorities, university pre-law offices and professional organizations.
It links to their pages and does not copy them. Each description is written for PreLaw Advisor.

## Where things are

| Piece                                                                                         | Location                                                                        |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Catalog (versioned seed)                                                                      | `src/lib/resources/seed.ts`                                                     |
| Filters and URL parsing (`?q=`, `?category=`, `?audience=`, organization type, resource type) | `src/lib/resources/filters.ts`                                                  |
| Public page                                                                                   | `src/app/resources/page.tsx`                                                    |
| Bookmarks with private notes (signed in)                                                      | `/saved-resources` (`saved_resources`, owner-only RLS, through `withUserScope`) |
| Admin: link status, last verified, retire and reinstate (audit-logged)                        | `/admin/resources`                                                              |
| Related resources in context (school tabs, workspace pages, guides, advising)                 | `src/server/resources.ts`                                                       |
| Migration                                                                                     | `drizzle/0032_resource_library.sql`                                             |

Topic keys are accepted with hyphens or underscores (`?category=fee-waivers` and
`?category=fee_waivers` are the same). The site's own links use hyphens.

## Loading and checking

```bash
npm run data:resources            # make library_resources match the seed (re-running changes nothing)
npm run data:resources -- check   # re-check every link; --slug <slug> and --limit N narrow it
```

The loader inserts and updates rows by slug. It never deletes. A resource that is no longer
wanted is retired by an administrator, who records when, who and why. The row stays, so bookmarks
and history survive.

## What "verified" means

- **Verified:** the page was fetched, and its title and content matched the description, on the
  date in `last_verified_on`, with a note saying what was seen. The checks in the first catalog
  were made by Claude (an AI assistant) as a delegated review for the site owner. Their notes begin
  with `AI_REVIEW_PREFIX` (`src/lib/resources/labels.ts`) so they can be told apart from checks
  by a person, and the owner may want to spot-check them before production.
- **Not machine-verified:** the page could not be read automatically. Typical causes are
  americanbar.org answering 403, studentaid.gov disallowing crawlers in robots.txt, and pages that
  answer 202 with no body. The link is still shown, labelled as such. A refusal is never taken to
  mean the page is gone, and the checker never tries to get around one.

The link check writes every result to `library_resource_checks`, an append-only table the app role
cannot read, and keeps the latest result on the resource. A link that moved or broke is flagged for
review on `/admin/resources` and is left out of "related resources" until someone fixes it.

## Coverage (2026-12-12)

The catalog holds 188 resources: 164 verified and 24 not machine-verified. In the first full link
check, 165 links opened, 23 were blocked, and 0 had moved or broken.

The thin topics are:

- **Interviews:** one resource.
- **Transfer:** none filed primarily under transfer. The topic is covered through CAS, ABA 509
  and ABA standards pages.
- **Fee waivers:** 3 resources.
- **Scholarships:** 7 resources.

Add to them only from official pages.
