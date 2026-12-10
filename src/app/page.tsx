import Link from "next/link";
import { sql } from "drizzle-orm";
import { Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { featuredAreas, taxonomyCounts } from "@/server/taxonomy";
import { medianLsats, schoolsByState, upcomingDeadlines } from "@/server/home";
import { worldSummary } from "@/server/world";
import { WORKSPACE_GROUPS } from "@/components/layout/nav-data";
import { ButtonLink } from "@/components/ui/button";
import { UsTileMap } from "@/components/data/us-tile-map";
import { LsatHistogram } from "@/components/data/lsat-histogram";
import { ArrowLink, Band, CTASection, SectionIntro } from "@/components/editorial/layout";

export const dynamic = "force-dynamic";

async function stats() {
  try {
    const r = await getDb().execute<{
      schools: number;
      y509: number | null;
      yemp: number | null;
      ybar: number | null;
    }>(sql`
      select (select count(*)::int from law_schools where directory_status = 'active') as schools,
        (select max(report_year) from admissions_statistics where verification_status = 'verified') as y509,
        (select max(graduation_year) from employment_reports where verification_status = 'verified') as yemp,
        (select max(report_year) from bar_passage_reports where verification_status = 'verified') as ybar`);
    return r.rows[0] ?? null;
  } catch (err) {
    console.error("Home stats unavailable", err instanceof Error ? err.message : "unknown");
    return null;
  }
}

/** Runs a home-page query; a failure hides that block instead of breaking the page. */
async function safely<T>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error(`Home ${what} unavailable`, err instanceof Error ? err.message : "unknown");
    return fallback;
  }
}

const KIND_LABEL: Record<string, string> = {
  regular: "Regular decision",
  priority: "Priority deadline",
  final: "Final deadline",
  early_decision: "Early decision",
  early_decision_2: "Early decision, round 2",
  scholarship: "Scholarship deadline",
  rolling: "Rolling",
  other: "Deadline",
};

/** Whole days from today (UTC) to a date-only ISO string. Rendered on the server only. */
const daysUntil = (iso: string) => {
  const t = new Date(`${iso}T00:00:00Z`).getTime();
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((t - today) / 86_400_000);
};

/** "today", "tomorrow" or "in N days" for a whole-day count. */
function dueInLabel(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** The applicant's journey, each stage pointing at pages that exist today. */
const PATHWAY: {
  step: string;
  title: string;
  body: string;
  links: { href: string; label: string }[];
}[] = [
  {
    step: "1",
    title: "Research",
    body: "Look up every ABA-approved J.D. program from its official disclosures, and compare up to four side by side.",
    links: [
      { href: "/schools", label: "Law school directory" },
      { href: "/compare", label: "Compare schools" },
      { href: "/areas-of-law", label: "Areas of law" },
    ],
  },
  {
    step: "2",
    title: "Prepare",
    body: "Learn how the LSAT works from LSAC’s own pages, track your scores, and find legal experience.",
    links: [
      { href: "/lsat-guide", label: "LSAT guide" },
      { href: "/lsat", label: "LSAT Center" },
      { href: "/experience", label: "Experience Finder" },
    ],
  },
  {
    step: "3",
    title: "Apply",
    body: "Build a checklist for each school from its verified requirements, then keep essays, letters and deadlines together.",
    links: [
      { href: "/admissions-guide", label: "Admissions guide" },
      { href: "/planner", label: "Application planner" },
      { href: "/applications", label: "My applications" },
    ],
  },
  {
    step: "4",
    title: "Plan",
    body: "Read published costs and outcomes, set your offers beside them, and see what each bar requires.",
    links: [
      { href: "/costs-and-outcomes", label: "Costs & outcomes" },
      { href: "/bar-admission", label: "Bar admission & MPRE" },
      { href: "/careers/pathways", label: "J.D. and non-J.D. pathways" },
    ],
  },
];

/** The workspace sections listed in the overview: every portal tab after the dashboard. */
const WORKSPACE_SECTIONS = WORKSPACE_GROUPS.filter((g) => g.tab !== false && g.key !== "dashboard");

export default async function HomePage() {
  const [s, user, areas, counts, world, byState, lsat, deadlines] = await Promise.all([
    stats(),
    getSessionUser(),
    safely("areas", () => featuredAreas(14), []),
    safely("taxonomy", () => taxonomyCounts(), null),
    safely("world", () => worldSummary(), null),
    safely("states", () => schoolsByState(), []),
    safely("lsat", () => medianLsats(), { values: [], year: null }),
    safely("deadlines", () => upcomingDeadlines(8), []),
  ]);
  const cycle = currentCycle();
  const account = user
    ? { href: "/dashboard", label: "Go to my workspace" }
    : { href: "/sign-up", label: "Create an account" };

  return (
    <div>
      {/* Hero: one primary action, a secondary one, and the directory search. */}
      <section aria-labelledby="hero-h" className="field-hero">
        <div className="page-x grid gap-x-16 gap-y-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:py-20">
          <div className="min-w-0">
            <p className="t-eyebrow">Law school research and application planning</p>
            <h1 id="hero-h" className="t-display mt-4">
              Your path to law school, one clear step at a time.
            </h1>
            <p className="t-lead mt-5 max-w-2xl text-white/95">
              Every ABA-approved law school, from the schools&rsquo; own official disclosures, and a
              private workspace for every part of your applications. Each figure names its source
              and year, and where a school has not published something, we say so.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={account.href} size="lg">
                {account.label}
              </ButtonLink>
              <ButtonLink href="/schools" size="lg" variant="secondary">
                Explore law schools
              </ButtonLink>
            </div>
          </div>

          <div className="min-w-0 border-white/35 lg:border-l lg:pl-12">
            <form action="/schools" method="get" role="search" aria-labelledby="home-q-label">
              <label id="home-q-label" htmlFor="home-q" className="text-lg font-bold">
                Search the law school directory
              </label>
              <p className="mt-1 text-[0.9375rem] text-white/90">
                Type a name, a place or what you are looking for.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="text-fg pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2"
                    aria-hidden
                  />
                  <input
                    id="home-q"
                    name="q"
                    type="search"
                    placeholder="Try “part-time schools in California”"
                    className="placeholder:text-fg-muted h-12 w-full rounded-md border-2 border-white py-0 pr-4 pl-11 text-base"
                  />
                </div>
                <button
                  type="submit"
                  className="pill-outline inline-flex h-12 items-center justify-center px-6 font-bold"
                >
                  Search
                </button>
              </div>
            </form>
            <ul className="mt-6 space-y-2 text-[0.9375rem]">
              <li>
                <Link href="/schools" className="font-bold underline underline-offset-4">
                  Browse all {s?.schools ?? ""} schools
                </Link>
              </li>
              <li>
                <Link href="/compare" className="font-bold underline underline-offset-4">
                  Compare schools side by side
                </Link>
              </li>
              <li>
                <Link href="/world" className="font-bold underline underline-offset-4">
                  {world
                    ? `${world.schools.toLocaleString("en-US")} law schools worldwide`
                    : "Law schools worldwide"}
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <Band labelledBy="how-h">
        <SectionIntro eyebrow="How it works" id="how-h" title="Four stages, one place">
          Move through the application cycle at your own pace. Research and the guides are open to
          everyone; your workspace keeps what you save.
        </SectionIntro>
        <ol className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-4">
          {PATHWAY.map((p) => (
            <li key={p.step} className="border-primary min-w-0 border-t-4 pt-5">
              <p className="t-eyebrow text-primary">Step {p.step}</p>
              <h3 className="t-h3 mt-2 text-[1.375rem]">{p.title}</h3>
              <p className="text-fg-muted mt-2">{p.body}</p>
              <ul className="mt-4 space-y-2">
                {p.links.map((l) => (
                  <li key={l.href}>
                    <ArrowLink href={l.href}>{l.label}</ArrowLink>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Band>

      {/* The schools in the data */}
      <Band tone="fog" labelledBy="field-h">
        <SectionIntro
          eyebrow="The directory"
          id="field-h"
          title={`${s?.schools ?? "All"} schools, in two pictures`}
        >
          Both are drawn from the schools&rsquo; latest published disclosures. They describe schools
          and past classes, not anyone&rsquo;s chances.
        </SectionIntro>
        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="min-w-0">
            <h3 className="t-h3">Where the schools are</h3>
            <div className="mt-4 max-w-2xl">
              <UsTileMap counts={byState} />
            </div>
          </div>
          <div className="min-w-0">
            <h3 className="t-h3">How median LSAT scores are spread</h3>
            <div className="mt-4">
              <LsatHistogram values={lsat.values} year={lsat.year} />
            </div>
            <dl className="border-border mt-8 grid grid-cols-3 gap-4 border-t pt-5">
              {[
                ["Standard 509", s?.y509 ? `through ${s.y509}` : "—", "admissions reports"],
                ["Employment", s?.yemp ? `class of ${s.yemp}` : "—", "latest outcomes"],
                ["Bar passage", s?.ybar ? `${s.ybar}` : "—", "latest report year"],
              ].map(([k, v, note]) => (
                <div key={k} className="min-w-0">
                  <dt className="t-eyebrow text-fg-muted">{k}</dt>
                  <dd className="num mt-1 text-lg font-bold">{v}</dd>
                  <dd className="t-meta">{note}</dd>
                </div>
              ))}
            </dl>
            <ArrowLink href="/methodology" className="mt-6">
              Where every figure comes from
            </ArrowLink>
          </div>
        </div>
      </Band>

      {/* Coming up */}
      <Band labelledBy="soon-h">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="min-w-0">
            <SectionIntro
              eyebrow="Deadlines"
              id="soon-h"
              title={`Coming up in the ${cycle.label} cycle`}
            />
            {deadlines.length ? (
              <ol className="border-fg mt-6 border-t-2">
                {deadlines.map((d) => {
                  const days = daysUntil(d.on);
                  return (
                    <li
                      key={`${d.slug}-${d.kind}-${d.on}`}
                      className="border-border grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b py-3"
                    >
                      <time dateTime={d.on} className="num text-lg leading-tight font-bold">
                        {formatDateOnly(d.on, { short: true }).replace(/, \d{4}$/, "")}
                        <span className="text-fg-muted block text-xs font-normal">
                          {d.on.slice(0, 4)}
                        </span>
                      </time>
                      <span className="min-w-0">
                        <Link
                          href={`/schools/${d.slug}?tab=requirements`}
                          className="hover:text-primary font-bold"
                        >
                          {d.school}
                        </Link>
                        <span className="text-fg-muted block text-sm">
                          {KIND_LABEL[d.kind] ?? d.label}
                          {d.binding ? " · binding" : ""}
                          {d.inferred ? " · year inferred from the page" : ""}
                        </span>
                      </span>
                      <span className="num text-fg-muted text-sm whitespace-nowrap">
                        {dueInLabel(days)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-fg-muted border-fg mt-6 border-t-2 pt-4">
                No verified deadlines are upcoming right now. Each school&rsquo;s requirements page
                lists what it has published.
              </p>
            )}
            <p className="t-meta mt-4 max-w-xl">
              Only deadlines a reviewer has verified against the school&rsquo;s own page are shown.
              Confirm dates with the school before you rely on them.
            </p>
          </div>
          <div className="min-w-0 lg:pt-16">
            <h3 className="t-h3">Keep your own dates in one place</h3>
            <p className="text-fg-muted mt-2">
              Save schools, and their verified deadlines, essays and recommenders sit in a private
              workspace with a calendar you can export.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href={account.href}>{account.label}</ButtonLink>
              <ButtonLink href="/planner" variant="secondary">
                See the planner
              </ButtonLink>
            </div>
          </div>
        </div>
      </Band>

      {/* What the workspace holds */}
      <Band tone="fog" labelledBy="ws-h">
        <SectionIntro
          eyebrow="Your workspace"
          id="ws-h"
          title="Everything for your applications, section by section"
          action={
            <ButtonLink href={account.href} variant="secondary">
              {user ? "Go to my workspace" : "Create a free account"}
            </ButtonLink>
          }
        >
          A private portal organized around the application cycle. What you enter stays in your
          account, and you choose what, if anything, an advisor sees.
        </SectionIntro>
        <dl className="mt-10 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {WORKSPACE_SECTIONS.map((g) => (
            <div key={g.key} className="border-border-strong min-w-0 border-t py-5">
              <dt className="font-bold">{g.label}</dt>
              <dd className="text-fg-muted mt-1 text-[0.9375rem]">{g.description}</dd>
            </div>
          ))}
        </dl>
      </Band>

      {/* Who it is for */}
      <Band labelledBy="who-h">
        <SectionIntro eyebrow="Who it is for" id="who-h" title="Start where you are" />
        <div className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-3">
          <div className="border-fg min-w-0 border-t-2 pt-5">
            <h3 className="t-h3">Applicants</h3>
            <p className="text-fg-muted mt-2">
              Keep your school list, a checklist for each application, essays with their history,
              recommenders, documents and offers in one private account.
            </p>
            <ArrowLink href={account.href} className="mt-4">
              {account.label}
            </ArrowLink>
          </div>
          <div className="border-fg min-w-0 border-t-2 pt-5">
            <h3 className="t-h3">Anyone researching</h3>
            <p className="text-fg-muted mt-2">
              Every school page, search, comparison and guide works without an account.
            </p>
            <ArrowLink href="/schools" className="mt-4">
              Explore law schools
            </ArrowLink>
          </div>
          <div className="border-fg min-w-0 border-t-2 pt-5">
            <h3 className="t-h3">Pre-law advisors</h3>
            <p className="text-fg-muted mt-2">
              Students choose which advisors to connect with. Connecting shares nothing; each
              student grants what an advisor may see, one item at a time, and can revoke it.
            </p>
            <ArrowLink href="/advising" className="mt-4">
              Connect with an advisor
            </ArrowLink>
          </div>
        </div>
      </Band>

      {/* Areas of law */}
      {areas.length ? (
        <Band tone="fog" labelledBy="areas-h">
          <SectionIntro
            eyebrow="Areas of law"
            id="areas-h"
            title="Law is many professions"
            action={
              <ArrowLink href="/areas-of-law">All {counts?.areas ?? ""} areas of law</ArrowLink>
            }
          >
            Read what lawyers in a field do, and see which schools publish a clinic, certificate or
            concentration in it.
          </SectionIntro>
          <ul className="mt-8 flex flex-wrap gap-2">
            {areas.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/areas-of-law/${a.slug}`}
                  className="border-border-strong bg-surface hover:border-primary hover:text-primary inline-flex rounded-full border px-4 py-2 text-[0.9375rem] font-semibold"
                >
                  {a.name}
                </Link>
              </li>
            ))}
          </ul>
        </Band>
      ) : null}

      {/* Principles and independence */}
      <Band labelledBy="data-h">
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div className="min-w-0">
            <SectionIntro
              eyebrow="Our principles"
              id="data-h"
              title="Official records, with their sources"
            />
            <ArrowLink href="/methodology" className="mt-5">
              Read the methodology
            </ArrowLink>
          </div>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {[
              [
                "Named sources",
                "Every figure links to the document it came from, the year it describes and the date we retrieved it.",
              ],
              [
                "Missing is not zero",
                "If a school has not published something, the page says “Not published”. Nothing is estimated.",
              ],
              [
                "No rankings, no odds",
                "Your numbers are shown against a school's published percentiles, never turned into a prediction.",
              ],
              [
                "An independent tool",
                "PreLaw Advisor is an independent educational planning tool, not part of any university, law school, the ABA or LSAC. It never submits anything to a law school on your behalf.",
              ],
            ].map(([t, d]) => (
              <div key={t} className="border-border min-w-0 border-t pt-4">
                <dt className="text-lg font-bold">{t}</dt>
                <dd className="text-fg-muted mt-1.5 text-[0.9375rem]">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>

      <CTASection
        title="Start with the schools. The rest follows."
        actions={
          <>
            <ButtonLink href={account.href} size="lg">
              {account.label}
            </ButtonLink>
            <ButtonLink href="/schools" size="lg" variant="secondary">
              Explore law schools
            </ButtonLink>
          </>
        }
      >
        {s?.schools ?? "Every"} ABA-approved J.D. programs, with the official record behind each
        one.
      </CTASection>
    </div>
  );
}
