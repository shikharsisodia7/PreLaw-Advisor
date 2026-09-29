import Link from "next/link";
import { sql } from "drizzle-orm";
import { Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { getSessionUser } from "@/lib/session";
import { featuredAreas, taxonomyCounts } from "@/server/taxonomy";
import { ButtonLink } from "@/components/ui/button";
import { HeroArt } from "@/components/editorial/hero-art";
import {
  ArrowLink,
  Band,
  CTASection,
  Eyebrow,
  SectionIntro,
  SplitFeature,
} from "@/components/editorial/layout";
import { PracticeAreaLink, StatStrip } from "@/components/editorial/data";

export const dynamic = "force-dynamic";

async function stats() {
  try {
    const r = await getDb().execute<{
      schools: number;
      y509: number | null;
      min509: number | null;
      yemp: number | null;
      minemp: number | null;
      ybar: number | null;
    }>(sql`
      select (select count(*)::int from law_schools where directory_status = 'active') as schools,
        (select max(report_year) from admissions_statistics where verification_status = 'verified') as y509,
        (select min(report_year) from admissions_statistics where verification_status = 'verified') as min509,
        (select max(graduation_year) from employment_reports where verification_status = 'verified') as yemp,
        (select min(graduation_year) from employment_reports where verification_status = 'verified') as minemp,
        (select max(report_year) from bar_passage_reports where verification_status = 'verified') as ybar`);
    return r.rows[0] ?? null;
  } catch (err) {
    console.error("Home stats unavailable", err instanceof Error ? err.message : "unknown");
    return null;
  }
}

async function taxonomy() {
  try {
    const [areas, counts] = await Promise.all([featuredAreas(12), taxonomyCounts()]);
    return { areas, counts };
  } catch (err) {
    console.error("Home taxonomy unavailable", err instanceof Error ? err.message : "unknown");
    return { areas: [], counts: null };
  }
}

const PATHS = [
  {
    n: "01",
    title: "Explore law schools",
    body: "Search every ABA-approved J.D. program by place, format, cost and published admissions figures. Each profile shows the year and the document behind every number.",
    href: "/schools",
    cta: "Open the directory",
  },
  {
    n: "02",
    title: "Explore areas of law",
    body: "Read what lawyers in a field actually do and where they work, then see which schools publish a clinic, certificate or concentration in it.",
    href: "/areas-of-law",
    cta: "Browse areas of law",
  },
  {
    n: "03",
    title: "Understand degrees and formats",
    body: "Full-time, part-time, hybrid, joint degrees, the LL.M. and master’s degrees for non-lawyers: what each one is, and what ABA approval does and does not cover.",
    href: "/degrees",
    cta: "Compare program types",
  },
  {
    n: "04",
    title: "Plan your applications",
    body: "Keep each school’s requirements, your essays, your recommenders and every deadline in one private workspace instead of a spreadsheet.",
    href: "/planner",
    cta: "See the planner",
  },
];

const WORKSPACE = [
  ["School list", "Save schools and record where each one stands."],
  ["Applications", "A checklist per school, built from its verified requirements."],
  ["Essays", "Drafts with version history, reused across schools."],
  ["Recommendations", "Who you asked, when, and what is still outstanding."],
  ["Deadlines", "Official and personal dates, exportable to your calendar."],
  ["Documents", "Private storage for résumés, transcripts and letters."],
  ["Offers", "Decisions, scholarships and the cost of each option."],
];

export default async function HomePage() {
  const [s, user, tax] = await Promise.all([stats(), getSessionUser(), taxonomy()]);
  const cycle = currentCycle();
  const range = (a: number | null | undefined, b: number | null | undefined) =>
    a && b ? `${a}–${String(b).slice(2)}` : "—";

  return (
    <div>
      {/* Hero */}
      <section className="bg-band-warm border-rule border-b-2">
        <div className="page-x grid gap-10 pt-10 pb-0 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16 lg:pt-16">
          <div className="pb-12 lg:pb-20">
            <Eyebrow>Independent law school research</Eyebrow>
            <h1 className="t-display mt-5">
              Build your path to law school with better information.
            </h1>
            <p className="t-lead text-fg-muted mt-6 max-w-2xl">
              Research law schools, understand the areas of law, compare official costs and
              outcomes, and plan every application in one private workspace. Each figure comes from
              an official source you can open and read.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/schools" size="lg">
                Explore law schools
              </ButtonLink>
              <ButtonLink href={user ? "/applications" : "/planner"} size="lg" variant="secondary">
                Build my application plan
              </ButtonLink>
            </div>
            <form
              action="/schools"
              method="get"
              role="search"
              className="border-border-strong mt-10 flex max-w-xl items-end gap-3 border-t pt-5"
            >
              <div className="min-w-0 flex-1">
                <label htmlFor="home-q" className="t-eyebrow text-fg-muted block">
                  Or search the directory
                </label>
                <div className="relative mt-2">
                  <Search
                    className="text-fg-muted pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2"
                    aria-hidden
                  />
                  <input
                    id="home-q"
                    name="q"
                    placeholder="part-time schools in California"
                    className="border-fg placeholder:text-fg-muted/80 text-fg w-full border-0 border-b bg-transparent py-2 pr-2 pl-7 text-[1.0625rem] focus:outline-none focus-visible:outline-none"
                  />
                </div>
              </div>
              <button className="text-primary hover:text-primary-strong pb-2 text-[0.9375rem] font-semibold underline-offset-4 hover:underline">
                Search
              </button>
            </form>
          </div>
          <div className="relative hidden min-h-[26rem] lg:block">
            <HeroArt className="absolute inset-0 h-full w-full" />
          </div>
        </div>
      </section>

      {/* Live dataset figures */}
      <Band flush innerClassName="py-10 sm:py-12">
        <h2 className="sr-only">What is in the database</h2>
        <StatStrip
          columns={4}
          stats={[
            {
              label: "ABA-approved J.D. schools",
              value: s?.schools ?? "—",
              note: "From the ABA Council’s current list",
            },
            {
              label: "Standard 509 report years",
              value: range(s?.min509, s?.y509),
              note: "Entering classes, fall of each year",
            },
            {
              label: "Employment outcomes",
              value: range(s?.minemp, s?.yemp),
              note: "Graduating classes",
            },
            {
              label: "Latest bar passage report",
              value: s?.ybar ?? "—",
              note: s?.ybar ? `First-time takers who graduated in ${s.ybar - 1}` : undefined,
            },
          ]}
        />
      </Band>

      {/* Mission */}
      <Band tone="fog" labelledBy="why-h">
        <SplitFeature
          heading={
            <>
              <Eyebrow>Why this exists</Eyebrow>
              <h2 id="why-h" className="t-h2 mt-3">
                Choosing a law school should not depend on who you happen to know.
              </h2>
            </>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>
              The facts that matter are public, but they are scattered. Admissions figures sit in
              one ABA disclosure, employment outcomes in another, bar passage in a third, and this
              year&rsquo;s requirements on each school&rsquo;s own website. Most applicants end up
              rebuilding all of it in a spreadsheet.
            </p>
            <p>
              PreLaw Advisor brings those official records into one place and keeps the link to each
              source, so you can check anything you read here. Where a school has not published
              something, we say so instead of filling the gap.
            </p>
            <p className="text-fg-muted">
              We do not rank schools and we do not estimate anyone&rsquo;s chances of admission.
            </p>
          </div>
        </SplitFeature>
      </Band>

      {/* Explore your path */}
      <Band labelledBy="paths-h">
        <SectionIntro id="paths-h" eyebrow="Explore your path" title="Four places to begin" />
        <ol className="mt-10">
          {PATHS.map((p) => (
            <li
              key={p.n}
              className="border-rule grid gap-x-10 gap-y-3 border-t py-8 first:border-t-2 md:grid-cols-[4rem_minmax(0,5fr)_minmax(0,7fr)] lg:py-10"
            >
              <span className="num text-primary font-serif text-2xl leading-none">{p.n}</span>
              <h3 className="t-h2 text-[1.625rem] sm:text-[1.875rem]">
                <Link href={p.href} className="hover:text-primary">
                  {p.title}
                </Link>
              </h3>
              <div>
                <p className="text-fg-muted text-[1.0625rem]">{p.body}</p>
                <ArrowLink href={p.href} className="mt-4">
                  {p.cta}
                </ArrowLink>
              </div>
            </li>
          ))}
        </ol>
      </Band>

      {/* Areas of law */}
      {tax.areas.length ? (
        <Band tone="warm" labelledBy="areas-h">
          <SectionIntro
            id="areas-h"
            eyebrow="Areas of law"
            title="Law is many professions under one name"
            action={<ArrowLink href="/areas-of-law">Explore all areas of law</ArrowLink>}
          >
            <p>
              {tax.counts ? `${tax.counts.areas} areas, from antitrust to water law. ` : null}
              Each one explains the work, the places lawyers do it and the related fields.
            </p>
          </SectionIntro>
          <div className="mt-10 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {tax.areas.map((a) => (
              <PracticeAreaLink
                key={a.slug}
                slug={a.slug}
                name={a.name}
                description={a.short_description}
              />
            ))}
          </div>
        </Band>
      ) : null}

      {/* Data and trust */}
      <Band tone="ink" labelledBy="data-h">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <p className="t-eyebrow text-[#f1e7cc]">How the data works</p>
            <h2 id="data-h" className="t-h2 mt-3">
              Official records, shown with their sources.
            </h2>
            <p className="mt-5 text-[1.0625rem] leading-[1.7] text-white/80">
              Every figure on a school profile names the document it came from, the year it
              describes and the date we retrieved it.
            </p>
            <ArrowLink href="/methodology" invert className="mt-6">
              Read the methodology
            </ArrowLink>
          </div>
          <dl className="grid gap-x-10 sm:grid-cols-2">
            {[
              [
                "ABA required disclosures",
                "Standard 509 reports, employment outcomes and bar passage, as each school filed them.",
              ],
              [
                "School admissions pages",
                `Requirements and deadlines for the ${cycle.label} cycle, read from each school’s own site and reviewed before they are published.`,
              ],
              [
                "Every year kept",
                "A new report never replaces an old one. Earlier years stay available on each profile.",
              ],
              [
                "Missing is not zero",
                "If a school has not published something, the profile says “Not published”. Nothing is estimated.",
              ],
              [
                "Evidence for every program",
                "A school appears under an area of law only when its own site names a clinic, certificate, center or concentration in it.",
              ],
              [
                "No predictions",
                "Your numbers are shown against a school’s published percentiles. They are never turned into odds.",
              ],
            ].map(([t, d]) => (
              <div key={t} className="border-t border-white/25 py-5">
                <dt className="font-serif text-[1.1875rem]">{t}</dt>
                <dd className="mt-1.5 text-[0.9375rem] text-white/75">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>

      {/* Application planning */}
      <Band labelledBy="plan-h">
        <SplitFeature
          heading={
            <>
              <Eyebrow>Application planning</Eyebrow>
              <h2 id="plan-h" className="t-h2 mt-3">
                One private workspace for the whole cycle.
              </h2>
              <p className="text-fg-muted mt-5 text-[1.0625rem]">
                Free to use. Your workspace is visible only to you, and you can delete your account
                and everything in it at any time.
              </p>
              <div className="mt-7">
                <ButtonLink href={user ? "/dashboard" : "/sign-up"} variant="secondary">
                  {user ? "Open my workspace" : "Create a free workspace"}
                </ButtonLink>
              </div>
            </>
          }
        >
          <dl className="rule-top">
            {WORKSPACE.map(([t, d]) => (
              <div
                key={t}
                className="border-border grid gap-1 border-b py-4 sm:grid-cols-[11rem_1fr] sm:gap-6"
              >
                <dt className="font-serif text-[1.125rem]">{t}</dt>
                <dd className="text-fg-muted text-[0.9375rem]">{d}</dd>
              </div>
            ))}
          </dl>
        </SplitFeature>
      </Band>

      <CTASection
        title="Start with the schools. The rest follows."
        actions={
          <>
            <ButtonLink href="/schools" size="lg" variant="inverse">
              Explore law schools
            </ButtonLink>
            <Link
              href="/areas-of-law"
              className="inline-flex h-12 items-center border border-white px-6 font-semibold text-white hover:bg-white hover:text-[#1f1f1f]"
            >
              Explore areas of law
            </Link>
          </>
        }
      >
        {s?.schools ?? "Every"} ABA-approved J.D. programs, with the official record behind each
        one.
      </CTASection>
    </div>
  );
}
