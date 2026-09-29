import Link from "next/link";
import { sql } from "drizzle-orm";
import { Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { getSessionUser } from "@/lib/session";
import { featuredAreas, taxonomyCounts } from "@/server/taxonomy";
import { ButtonLink } from "@/components/ui/button";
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

const STEPS = [
  {
    title: "Explore schools",
    body: "Search every ABA-approved J.D. program by place, format, cost and published admissions figures.",
    href: "/schools",
    cta: "Open the directory",
  },
  {
    title: "Learn the fields",
    body: "Read what lawyers in each area of law do, and see which schools publish a clinic, certificate or concentration in it.",
    href: "/areas-of-law",
    cta: "Browse areas of law",
  },
  {
    title: "Check the costs",
    body: "Compare tuition, grants, employment outcomes and bar passage, each from the year shown.",
    href: "/costs-and-outcomes",
    cta: "See costs and outcomes",
  },
  {
    title: "Plan your applications",
    body: "Keep each school's requirements, your essays, your recommenders and every deadline in one private workspace.",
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
      <section className="field-hero">
        <div className="page-x pt-16 pb-20 sm:pt-24 sm:pb-28 lg:pt-32 lg:pb-36">
          <h1 className="t-display max-w-4xl">
            Choose your law school with the facts in front of you.
          </h1>
          <p className="t-lead mt-8 max-w-2xl text-white/95">
            Research every ABA-approved law school from official records, understand the areas of
            law, compare costs and outcomes, and plan each application in one private workspace.
            Every figure comes from a source you can open and read.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <ButtonLink href={user ? "/dashboard" : "/sign-up"} size="lg" variant="inverse">
              {user ? "Open my workspace" : "Start your plan"}
            </ButtonLink>
            <ButtonLink href="/schools" size="lg" variant="secondary">
              Explore law schools
            </ButtonLink>
          </div>
          <form action="/schools" method="get" role="search" className="mt-12 max-w-xl">
            <label htmlFor="home-q" className="t-eyebrow block text-[#bfe6ff]">
              Or search the directory
            </label>
            <div className="mt-3 flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#4d5366]"
                  aria-hidden
                />
                <input
                  id="home-q"
                  name="q"
                  type="search"
                  placeholder="part-time schools in California"
                  className="h-12 w-full rounded-full border-2 border-white bg-white py-0 pr-4 pl-12 text-base text-[#161618] placeholder:text-[#4d5366]"
                />
              </div>
              <button className="pill-dark inline-flex h-12 items-center rounded-full px-6 font-bold hover:bg-white hover:text-[#161618]">
                Search
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Four steps on lime */}
      <section aria-labelledby="steps-h" className="bg-bg">
        <div className="page-x -mt-10 pb-6 sm:-mt-14">
          <div className="bg-lime text-on-lime px-6 py-12 sm:px-10 sm:py-16">
            <h2 id="steps-h" className="sr-only">
              How to use PreLaw Advisor
            </h2>
            <ol className="grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-0">
              {STEPS.map((p, i) => (
                <li
                  key={p.href}
                  className="lg:border-on-lime/40 lg:px-8 lg:first:pl-0 lg:last:pr-0 lg:[&:not(:first-child)]:border-l"
                >
                  <span aria-hidden className="num block text-[4.5rem] leading-none font-bold">
                    {i + 1}
                  </span>
                  <h3 className="t-h3 mt-6 text-[1.75rem] leading-[1.1]">{p.title}</h3>
                  <p className="mt-4 text-[1.0625rem] leading-[1.55]">{p.body}</p>
                  <Link
                    href={p.href}
                    className="mt-4 inline-block font-bold underline decoration-2 underline-offset-4"
                  >
                    {p.cta}
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Live dataset figures */}
      <Band tone="plain" flush innerClassName="py-14 sm:py-16">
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

      {/* The guide, in a gradient-bordered card */}
      <section aria-labelledby="guide-h" className="bg-bg">
        <div className="page-x pb-16 sm:pb-24">
          <div className="card-gradient mx-auto max-w-4xl p-8 sm:p-14">
            <h2 id="guide-h" className="t-h1 max-w-2xl">
              Your complete law school application guide
            </h2>
            <hr className="border-fg mt-8 w-16 border-t-[3px]" />
            <p className="t-lead mt-8 max-w-2xl">
              It&rsquo;s go time, and the guide covers each step: the LSAT or GRE, the personal
              statement, letters of recommendation, fee waivers and the deadlines that matter. Read
              it once, then use the planner to keep track.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/admissions-guide" size="lg">
                Read the admissions guide
              </ButtonLink>
              <ButtonLink href="/degrees" size="lg" variant="secondary">
                Compare program types
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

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
          <div className="space-y-5 text-[1.125rem] leading-[1.7]">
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

      {/* Areas of law */}
      {tax.areas.length ? (
        <Band tone="plain" labelledBy="areas-h">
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
            <p className="t-eyebrow text-[#a9ddfb]">How the data works</p>
            <h2 id="data-h" className="t-h2 mt-3">
              Official records, shown with their sources.
            </h2>
            <p className="mt-5 text-lg leading-[1.7] text-white/85">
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
                <dt className="text-lg font-bold">{t}</dt>
                <dd className="mt-1.5 text-base text-white/80">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>

      {/* Application planning */}
      <Band tone="warm" labelledBy="plan-h">
        <SplitFeature
          heading={
            <>
              <Eyebrow>Application planning</Eyebrow>
              <h2 id="plan-h" className="t-h2 mt-3">
                One private workspace for the whole cycle.
              </h2>
              <p className="text-fg-muted mt-5 text-lg">
                Free to use. Your workspace is visible only to you, and you can delete your account
                and everything in it at any time.
              </p>
              <div className="mt-7">
                <ButtonLink href={user ? "/dashboard" : "/sign-up"} size="lg">
                  {user ? "Open my workspace" : "Create an account"}
                </ButtonLink>
              </div>
            </>
          }
        >
          <dl className="bg-surface border-border overflow-hidden rounded-xl border">
            {WORKSPACE.map(([t, d]) => (
              <div
                key={t}
                className="border-border grid gap-1 border-b px-5 py-4 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-6"
              >
                <dt className="text-base font-bold">{t}</dt>
                <dd className="text-fg-muted text-base">{d}</dd>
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
              className="inline-flex h-12 items-center rounded-full border-2 border-white px-8 text-[1.0625rem] font-bold text-white hover:bg-white hover:text-[#161618]"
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
