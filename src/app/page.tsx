import Image from "next/image";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ArrowRight, Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { featuredAreas } from "@/server/taxonomy";
import { homeFacts, medianLsats, upcomingDeadlines, type HomeFacts } from "@/server/home";
import { WORKSPACE_GROUPS } from "@/components/layout/nav-data";
import { ButtonLink } from "@/components/ui/button";
import { LsatHistogram } from "@/components/data/lsat-histogram";
import { ArrowLink } from "@/components/editorial/layout";
import { EditorialRow, HeadingRule } from "@/components/home/editorial";
import { Faq } from "@/components/home/faq";
import { JourneyPanel, type JourneyStage } from "@/components/home/journey-panel";
import heroPhoto from "@/assets/photos/hero-campus-walk.jpg";
import libraryPhoto from "@/assets/photos/library-reading-room.jpg";
import justicePhoto from "@/assets/photos/justice-statue.jpg";
import laptopPhoto from "@/assets/photos/students-laptop.jpg";
import graduatePhoto from "@/assets/photos/graduate-with-book.jpg";
import studyPhoto from "@/assets/photos/study-group-cafe.jpg";
import professorPhoto from "@/assets/photos/professor-lecture.jpg";

export const dynamic = "force-dynamic";

/** Report years of the latest verified ABA data, for the data section. */
async function dataYears() {
  const r = await getDb().execute<{
    y509: number | null;
    yemp: number | null;
    ybar: number | null;
  }>(sql`
    select
      (select max(report_year) from admissions_statistics where verification_status = 'verified') as y509,
      (select max(graduation_year) from employment_reports where verification_status = 'verified') as yemp,
      (select max(report_year) from bar_passage_reports where verification_status = 'verified') as ybar`);
  return r.rows[0] ?? null;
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

function dueInLabel(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** A count for prose, or nothing when it could not be read (never a made-up number). */
const n = (v: number | undefined | null) =>
  typeof v === "number" ? v.toLocaleString("en-US") : null;

function journey(signedIn: boolean): JourneyStage[] {
  return [
    {
      title: "Explore your options",
      body: "See every ABA-approved law school from its official disclosures, then look past the J.D. to the work lawyers do.",
      links: [
        { href: "/schools", label: "Find U.S. law schools" },
        { href: "/world", label: "Explore international law schools" },
        { href: "/careers", label: "Discover legal careers" },
        { href: "/areas-of-law", label: "Explore areas of law" },
        { href: "/degrees", label: "Understand law degrees" },
        { href: "/undergraduate-majors", label: "Explore undergraduate majors" },
      ],
    },
    {
      title: "Prepare for law school",
      body: "Build the record schools read: your coursework, an admission test, legal experience and the written parts of an application.",
      links: [
        { href: "/admissions-guide#record", label: "Undergraduate academic planning" },
        { href: "/lsat-guide", label: "LSAT and GRE preparation" },
        { href: "/experience", label: "Legal internships and experiences" },
        { href: "/admissions-guide#timing", label: "Application timelines" },
        { href: "/admissions-guide#statement", label: "Personal statements" },
        { href: "/admissions-guide#letters", label: "Recommendations" },
      ],
    },
    {
      title: "Pay for law school",
      body: "Read each school's published tuition, grants and outcomes, find outside scholarships, and plan what you would borrow and repay.",
      links: [
        { href: "/scholarships", label: "Scholarship discovery" },
        { href: "/costs-and-outcomes", label: "Financial aid" },
        { href: "/compare", label: "Tuition comparisons" },
        { href: "/costs-and-outcomes#sources", label: "Cost of attendance" },
        { href: "/finances", label: "Debt projections" },
        { href: "/finances/new", label: "Repayment planning" },
        { href: "/resources?category=fee-waivers", label: "Application fee waivers" },
      ],
    },
    {
      title: "Start your application",
      body: "Keep one record for every school: its checklist, essays, letters, documents and dates, with progress counted from what you finish.",
      links: [
        signedIn
          ? { href: "/dashboard", label: "Go to your dashboard" }
          : { href: "/sign-up", label: "Create an account" },
        { href: "/profile", label: "Build an applicant profile" },
        { href: "/saved", label: "Select law schools" },
        { href: "/applications", label: "Manage applications" },
        { href: "/deadlines", label: "Track deadlines" },
        { href: "/documents", label: "Organize documents" },
        { href: "/dashboard", label: "Monitor application readiness" },
      ],
    },
  ];
}

/** The workspace sections listed in the applications section: every portal tab but the dashboard. */
const WORKSPACE_SECTIONS = WORKSPACE_GROUPS.filter((g) => g.tab !== false && g.key !== "dashboard");

function faq(facts: HomeFacts | null) {
  return [
    {
      q: "Is PreLaw Advisor free to use?",
      a: "Yes. Every school page, search, comparison and guide is open without an account, and the private workspace is free.",
    },
    {
      q: "Where do the numbers come from?",
      a: (
        <>
          Admissions, cost, enrollment, employment and bar-passage figures come from the reports
          each law school files with the American Bar Association. Deadlines, requirements, clinics
          and programs come from each school&rsquo;s own website and are checked against that page
          before they are shown. Every figure names its source and year.{" "}
          <Link href="/methodology" className="link">
            Read the methodology
          </Link>
          .
        </>
      ),
    },
    {
      q: "Will it tell me my chances, or which school is best?",
      a: "No. PreLaw Advisor does not rank schools or predict admission. It shows your numbers beside each school's published percentiles so you can read them for yourself.",
    },
    {
      q: "Can I submit my law school applications here?",
      a: "No. Law schools take applications through their own systems, most of them through LSAC. PreLaw Advisor helps you plan and track your applications; it never submits anything for you.",
    },
    {
      q: "Who can see what I save?",
      a: "Only you. If you connect with a pre-law advisor, nothing is shared until you grant it, item by item, and you can withdraw access at any time.",
    },
    {
      q: "What if a figure is missing or looks wrong?",
      a: (
        <>
          When a school has not published something, the page says so instead of showing a zero or
          an estimate. If a figure looks wrong, use{" "}
          <Link href="/report" className="link">
            Report an issue
          </Link>
          ; a reviewer checks it against the official source.
        </>
      ),
    },
    {
      q: "Do I need a particular major to go to law school?",
      a: (
        <>
          No. Law schools admit graduates of every field of study.{" "}
          <Link href="/undergraduate-majors" className="link">
            Browse undergraduate majors
          </Link>{" "}
          to see how fields are classified; a major is recorded as you describe it and never scored.
        </>
      ),
    },
    {
      q: "Is PreLaw Advisor part of a university or law school?",
      a: `No. It is an independent educational planning tool and is not affiliated with, endorsed by, or sponsored by any university, the ABA, LSAC or any law school${
        facts ? ` among the ${n(facts.schools)} it describes` : ""
      }.`,
    },
  ];
}

/** "12 verified opportunities are listed now." */
function opportunitiesListed(count: number): string {
  const noun = count === 1 ? "opportunity is" : "opportunities are";
  return `${n(count)} verified ${noun} listed now.`;
}

export default async function HomePage() {
  const [user, facts, years, areas, lsat, deadlines] = await Promise.all([
    getSessionUser(),
    safely("facts", () => homeFacts(), null),
    safely("years", () => dataYears(), null),
    safely("areas", () => featuredAreas(12), []),
    safely("lsat", () => medianLsats(), { values: [], year: null }),
    safely("deadlines", () => upcomingDeadlines(6), []),
  ]);
  const cycle = currentCycle();
  const account = user
    ? { href: "/dashboard", label: "Go to my workspace" }
    : { href: "/sign-up", label: "Start your plan" };

  return (
    <div>
      {/* Hero: a photograph the navigation bar sits on, one primary action. */}
      <section aria-labelledby="hero-h" className="photo-hero">
        <div className="photo-hero__image">
          <Image
            src={heroPhoto}
            alt=""
            fill
            priority
            placeholder="blur"
            sizes="100vw"
            className="object-cover object-[64%_center] lg:object-[72%_35%]"
          />
        </div>
        <div className="photo-hero__scrim" aria-hidden />
        <div className="page-x flex min-h-[34rem] flex-col justify-end pt-16 pb-14 sm:min-h-[38rem] lg:min-h-[min(46rem,calc(100svh-3rem))] lg:justify-center lg:pt-10 lg:pb-24">
          <div className="max-w-[40rem]">
            <h1
              id="hero-h"
              className="text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.03em] sm:text-[4rem] lg:text-[5.25rem]"
            >
              Law school starts here.
            </h1>
            <p className="mt-6 max-w-[34rem] text-[1.1875rem] leading-relaxed text-white sm:text-[1.375rem]">
              Research every ABA-approved law school from its official records, prepare for the
              LSAT, find legal experience, and keep every part of your applications in one private
              place.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link
                href={account.href}
                className="pill-light inline-flex h-14 items-center px-8 text-[1.0625rem] font-bold hover:opacity-90"
              >
                {account.label}
              </Link>
              <Link
                href="/schools"
                className="group inline-flex items-center gap-2 text-[1.0625rem] font-bold text-white underline decoration-white/60 underline-offset-[6px] hover:decoration-white"
              >
                Explore law schools
                <ArrowRight
                  className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* The journey */}
      <section aria-labelledby="journey-h" className="bg-bg">
        <div className="page-x py-16 sm:py-20 lg:py-24">
          <h2 id="journey-h" className="sr-only">
            Four stages from first questions to a finished application
          </h2>
          <JourneyPanel labelledBy="journey-h" stages={journey(!!user)} />
        </div>
      </section>

      {/* Finding the right law school */}
      <section aria-labelledby="find-h" className="bg-bg">
        <div className="page-x pb-20 sm:pb-24 lg:pb-28">
          <EditorialRow
            id="find-h"
            image={libraryPhoto}
            alt="Students working at long tables in a large library reading room"
            eyebrow="Finding the right law school"
            title="Every school, read from its own records"
            ratio="aspect-[4/3] lg:aspect-[5/4]"
          >
            <p className="text-fg-muted">
              Search the directory by name, place or what matters to you: test scores and GPA,
              tuition, bar passage and jobs, part-time and evening programs, clinics, joint degrees
              and areas of law. Set up to four schools side by side, with no winner named.
            </p>
            <form action="/schools" method="get" role="search" aria-label="Law school directory">
              <label htmlFor="home-q" className="text-[0.9375rem] font-bold">
                Search the law school directory
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="text-fg-muted pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2"
                    aria-hidden
                  />
                  <input
                    id="home-q"
                    name="q"
                    type="search"
                    placeholder="Try “part-time programs in California”"
                    className="control h-12 w-full rounded-full! pr-4 pl-12 text-base"
                  />
                </div>
                <button
                  type="submit"
                  className="pill-dark hover:bg-primary-strong h-12 rounded-full px-7 font-bold"
                >
                  Search
                </button>
              </div>
            </form>
            {facts ? (
              <dl className="border-border grid grid-cols-3 gap-4 border-t pt-5">
                {[
                  [n(facts.schools), "ABA-approved schools"],
                  [n(facts.clinics), "verified clinics"],
                  [n(facts.jointDegrees), "joint degrees"],
                ].map(([v, k]) => (
                  <div key={k} className="min-w-0">
                    <dd className="num text-[1.75rem] leading-none font-extrabold">{v}</dd>
                    <dt className="text-fg-muted mt-1.5 text-sm">{k}</dt>
                  </div>
                ))}
              </dl>
            ) : null}
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              <ArrowLink href="/schools?view=map">See schools on a map</ArrowLink>
              <ArrowLink href="/compare">Compare schools</ArrowLink>
            </div>
          </EditorialRow>
        </div>
      </section>

      {/* Exploring the legal profession */}
      <section aria-labelledby="explore-h" className="bg-band">
        <div className="page-x py-20 sm:py-24">
          <EditorialRow
            id="explore-h"
            image={justicePhoto}
            alt="A bronze statue of Justice holding scales"
            eyebrow="Exploring the legal profession"
            title="Law is many professions"
            reverse
            ratio="aspect-[4/3]"
            position="center 30%"
          >
            <p className="text-fg-muted">
              Read what lawyers in each field do, which schools publish a clinic, certificate or
              concentration in it, and where a law degree leads, with official pay and outlook
              figures where a government source publishes them.
            </p>
            {areas.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Some areas of law">
                {areas.map((a) => (
                  <li key={a.slug}>
                    <Link
                      href={`/areas-of-law/${a.slug}`}
                      className="border-border-strong bg-surface hover:border-primary hover:text-primary inline-flex rounded-full border px-3.5 py-1.5 text-[0.9063rem] font-semibold"
                    >
                      {a.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              <ArrowLink href="/areas-of-law">
                {facts ? `All ${n(facts.areas)} areas of law` : "All areas of law"}
              </ArrowLink>
              <ArrowLink href="/careers">
                {facts ? `${n(facts.careers)} legal careers` : "Legal careers"}
              </ArrowLink>
              <ArrowLink href="/bar-admission">Bar admission by jurisdiction</ArrowLink>
            </div>
          </EditorialRow>
        </div>
      </section>

      {/* Understanding admissions and preparing academically */}
      <section aria-labelledby="admit-h" className="bg-bg">
        <div className="page-x py-20 sm:py-24">
          <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="min-w-0">
              <p className="t-eyebrow text-primary">Understanding admissions</p>
              <h2 id="admit-h" className="t-h1 mt-3">
                What a law school reads
              </h2>
              <HeadingRule />
              <p className="text-fg-muted mt-6 text-[1.0625rem] leading-relaxed">
                An application brings together an admission test, your academic record, a personal
                statement, letters of recommendation, a résumé and answers about character and
                fitness. Each school publishes its own rules, and its 509 report shows the scores
                and GPAs of the class it admitted.
              </p>
              <ol className="border-border mt-8 divide-y border-y">
                {[
                  ["#test", "An admission test", "The LSAT, and the GRE where a school accepts it"],
                  ["#record", "Your academic record", "Every college transcript, through LSAC"],
                  ["#statement", "A personal statement", "Plus any supplemental essays"],
                  ["#letters", "Letters of recommendation", "Usually two or three"],
                  ["#resume", "A résumé and addenda", "Work, activities and explanations"],
                  ["#fitness", "Character and fitness", "Answered fully and honestly"],
                ].map(([href, t, d], i) => (
                  <li key={href}>
                    <Link
                      href={`/admissions-guide${href}`}
                      className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-3 py-3.5"
                    >
                      <span className="text-fg-muted num font-bold">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="group-hover:text-primary block font-bold">{t}</span>
                        <span className="text-fg-muted block text-sm">{d}</span>
                      </span>
                      <ArrowRight
                        className="text-fg-muted group-hover:text-primary h-4 w-4"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
            <div className="min-w-0 lg:pt-2">
              <div className="border-border bg-surface-muted border p-6 sm:p-8">
                <p className="t-eyebrow text-primary">Preparing academically</p>
                <h3 className="t-h2 mt-3">How median LSAT scores are spread across schools</h3>
                <p className="text-fg-muted mt-3">
                  Each bar counts schools whose admitted class had a median LSAT in that range. It
                  describes past classes, not anyone&rsquo;s chances.
                </p>
                <div className="mt-6">
                  <LsatHistogram values={lsat.values} year={lsat.year} />
                </div>
                <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
                  <ArrowLink href="/lsat-guide">How the LSAT works</ArrowLink>
                  <ArrowLink href="/lsat">Track your scores in the LSAT Center</ArrowLink>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Finding legal experience */}
      <section aria-labelledby="exp-h" className="bg-bg">
        <div className="page-x pb-20 sm:pb-24">
          <EditorialRow
            id="exp-h"
            image={laptopPhoto}
            alt="A group of students looking at a laptop together and smiling"
            eyebrow="Finding legal experience"
            title="Experience you can verify"
            ratio="aspect-[3/2]"
            position="center 40%"
          >
            <p className="text-fg-muted">
              Internships, research positions, court and legal-aid volunteering, pipeline programs
              and fellowships. A listing appears only after a reviewer has read the
              organization&rsquo;s own page, and each shows when it was last checked.
            </p>
            {facts?.opportunities ? (
              <p className="font-semibold">{opportunitiesListed(facts.opportunities)}</p>
            ) : null}
            <div className="flex flex-wrap gap-3 pt-1">
              <ButtonLink href="/experience">Open the Experience Finder</ButtonLink>
              <ButtonLink href="/activities" variant="secondary">
                Record your own activities
              </ButtonLink>
            </div>
          </EditorialRow>
        </div>
      </section>

      {/* Paying for law school and discovering scholarships */}
      <section aria-labelledby="pay-h" className="field-sand">
        <div className="page-x py-20 sm:py-24">
          <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="min-w-0">
              <p className="t-eyebrow text-primary">Paying for law school</p>
              <h2 id="pay-h" className="t-h1 mt-3">
                Know the cost before you commit
              </h2>
              <HeadingRule />
              <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
                <div className="border-fg min-w-0 border-t-2 pt-5">
                  <h3 className="t-h3">Published costs and outcomes</h3>
                  <p className="mt-2 leading-relaxed">
                    Tuition, living costs, grants and conditional scholarships from each
                    school&rsquo;s 509 report, set beside its employment and bar-passage outcomes.
                  </p>
                  <ArrowLink href="/costs-and-outcomes" className="mt-4">
                    Costs and outcomes
                  </ArrowLink>
                </div>
                <div className="border-fg min-w-0 border-t-2 pt-5">
                  <h3 className="t-h3">Discovering scholarships</h3>
                  <p className="mt-2 leading-relaxed">
                    Outside scholarships from bar associations, foundations and public-interest
                    groups, each with its official page, deadline and the date it was checked.
                  </p>
                  <ArrowLink href="/scholarships" className="mt-4">
                    Scholarship Finder
                  </ArrowLink>
                </div>
                <div className="border-fg min-w-0 border-t-2 pt-5">
                  <h3 className="t-h3">Borrowing and repayment</h3>
                  <p className="mt-2 leading-relaxed">
                    Build cost scenarios with federal loan rates as labeled, editable defaults.
                    Published figures, your assumptions and the projection are kept apart.
                  </p>
                  <ArrowLink href="/finances" className="mt-4">
                    Financial planning
                  </ArrowLink>
                </div>
                <div className="border-fg min-w-0 border-t-2 pt-5">
                  <h3 className="t-h3">Comparing aid offers</h3>
                  <p className="mt-2 leading-relaxed">
                    Enter each school&rsquo;s offer and read the net cost side by side, with any
                    conditions the school attached.
                  </p>
                  <ArrowLink href="/costs" className="mt-4">
                    Compare offers
                  </ArrowLink>
                </div>
              </div>
            </div>
            <div className="relative aspect-[4/5] min-w-0 overflow-hidden">
              <Image
                src={graduatePhoto}
                alt="A smiling graduate in a cap and gown holding a book"
                fill
                placeholder="blur"
                sizes="(min-width: 64rem) 34vw, 100vw"
                className="object-cover object-[60%_center]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Managing applications */}
      <section aria-labelledby="apps-h" className="bg-bg">
        <div className="page-x py-20 sm:py-24">
          <EditorialRow
            id="apps-h"
            image={studyPhoto}
            alt="Four students working together at a table with laptops and coffee"
            eyebrow="Managing applications"
            title="One record for every application"
            ratio="aspect-[4/3]"
          >
            <p className="text-fg-muted">
              A private portal organized around the application cycle. Each school gets a checklist
              built from its verified requirements, and progress is counted from what you have
              actually finished.
            </p>
            <dl className="border-border divide-border divide-y border-y">
              {WORKSPACE_SECTIONS.map((g) => (
                <div
                  key={g.key}
                  className="grid gap-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4"
                >
                  <dt className="font-bold">{g.label}</dt>
                  <dd className="text-fg-muted text-[0.9375rem]">{g.description}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-3 pt-1">
              <ButtonLink href={account.href}>
                {user ? "Go to my workspace" : "Create a free account"}
              </ButtonLink>
              <ButtonLink href="/planner" variant="secondary">
                See how the planner works
              </ButtonLink>
            </div>
          </EditorialRow>
        </div>
      </section>

      {/* Working with a pre-law advisor */}
      <section aria-labelledby="adv-h" className="field-slate">
        <div className="page-x grid items-center gap-x-16 gap-y-10 py-20 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="relative aspect-[4/3] min-w-0 overflow-hidden lg:aspect-[4/5]">
            <Image
              src={professorPhoto}
              alt="A teacher speaking with students seated in a lecture hall"
              fill
              placeholder="blur"
              sizes="(min-width: 64rem) 34vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="t-eyebrow text-slate-accent">Working with a pre-law advisor</p>
            <h2 id="adv-h" className="t-h1 mt-3">
              Your advisor sees what you choose to share
            </h2>
            <span aria-hidden className="mt-6 block h-[3px] w-12 bg-white" />
            <p className="mt-6 text-[1.0625rem] leading-relaxed text-white/90">
              Connect with a pre-law advisor from your college. Connecting shares nothing: you grant
              access one item at a time, your school list, an essay, a deadline, and you can
              withdraw it whenever you like. Advisors keep notes, schedule appointments and print
              readiness summaries only for what students have shared.
            </p>
            <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-3">
              {[
                ["Nothing by default", "A new connection can see nothing until you grant it."],
                ["Item by item", "Share one essay or one deadline without sharing the rest."],
                ["Revocable", "Withdrawing access takes effect immediately."],
              ].map(([t, d]) => (
                <div key={t} className="min-w-0 border-t border-white/30 pt-4">
                  <dt className="font-bold">{t}</dt>
                  <dd className="mt-1 text-[0.9375rem] text-white/85">{d}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/advising">Connect with an advisor</ButtonLink>
              <ButtonLink href="/for-advisors" variant="secondary">
                Information for advisors
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming deadlines and the data behind the site */}
      <section aria-labelledby="soon-h" className="bg-bg">
        <div className="page-x grid gap-x-16 gap-y-14 py-20 sm:py-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="min-w-0">
            <p className="t-eyebrow text-primary">Deadlines</p>
            <h2 id="soon-h" className="t-h1 mt-3">
              Coming up in the {cycle.label} cycle
            </h2>
            {deadlines.length ? (
              <ol className="border-fg mt-8 border-t-2">
                {deadlines.map((d) => {
                  const days = daysUntil(d.on);
                  return (
                    <li
                      key={`${d.slug}-${d.kind}-${d.on}`}
                      className="border-border grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b py-3.5"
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
              <p className="text-fg-muted border-fg mt-8 border-t-2 pt-4">
                No verified deadlines are upcoming right now. Each school&rsquo;s requirements page
                lists what it has published.
              </p>
            )}
            <p className="t-meta mt-4 max-w-xl">
              Only deadlines a reviewer has verified against the school&rsquo;s own page are shown.
              Confirm dates with the school before you rely on them.
            </p>
            <ArrowLink href="/deadlines" className="mt-5">
              Keep your own deadlines and export a calendar
            </ArrowLink>
          </div>

          <div className="min-w-0">
            <p className="t-eyebrow text-primary">Understanding the data</p>
            <h2 className="t-h2 mt-3">Official records, with their sources</h2>
            <dl className="mt-6 space-y-5">
              {[
                [
                  "Named sources",
                  "Every figure links to the document it came from, the year it describes and the date it was retrieved.",
                ],
                [
                  "Missing is not zero",
                  "If a school has not published something, the page says so. Nothing is estimated.",
                ],
                [
                  "No rankings, no odds",
                  "Your numbers are shown against published percentiles, never turned into a prediction.",
                ],
              ].map(([t, d]) => (
                <div key={t} className="border-border border-t pt-4">
                  <dt className="font-bold">{t}</dt>
                  <dd className="text-fg-muted mt-1 text-[0.9375rem]">{d}</dd>
                </div>
              ))}
            </dl>
            {years ? (
              <dl className="border-fg mt-7 grid grid-cols-3 gap-4 border-t-2 pt-5">
                {[
                  ["Standard 509", years.y509 ? `${years.y509}` : null, "admissions reports"],
                  ["Employment", years.yemp ? `Class of ${years.yemp}` : null, "latest outcomes"],
                  ["Bar passage", years.ybar ? `${years.ybar}` : null, "latest report"],
                ].map(([k, v, note]) => (
                  <div key={k} className="min-w-0">
                    <dt className="t-eyebrow text-fg-muted">{k}</dt>
                    <dd className="num mt-1 text-lg font-bold">{v ?? "Not available"}</dd>
                    <dd className="t-meta">{note}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <ArrowLink href="/methodology" className="mt-6">
              Where every figure comes from
            </ArrowLink>
          </div>
        </div>
      </section>

      {/* Frequently asked questions */}
      <section aria-labelledby="faq-h" className="bg-band">
        <div className="page-x grid gap-x-16 gap-y-8 py-20 sm:py-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div className="min-w-0">
            <h2 id="faq-h" className="t-h1">
              Frequently asked questions
            </h2>
            <HeadingRule />
            <p className="text-fg-muted mt-6">
              Something else?{" "}
              <Link href="/about" className="link">
                Read about PreLaw Advisor
              </Link>{" "}
              or{" "}
              <Link href="/report" className="link">
                send us a question
              </Link>
              .
            </p>
          </div>
          <Faq items={faq(facts)} />
        </div>
      </section>

      {/* Resources for advisors and institutions */}
      <section aria-labelledby="inst-h" className="bg-bg">
        <div className="page-x py-20 sm:py-24">
          <h2 id="inst-h" className="sr-only">
            Resources for advisors and institutions
          </h2>
          <div className="grid gap-8 md:grid-cols-2">
            {[
              {
                title: "For pre-law advisors",
                body: "See only what each student has shared with you, keep notes and appointments, and print readiness summaries. Aggregate reports hide any group smaller than five students.",
                href: "/for-advisors",
                cta: "Resources for advisors",
              },
              {
                title: "For law schools and institutions",
                body: "Every figure is traceable to its official source. Send a correction with the source, read how data is kept current, or plan an institutional pilot.",
                href: "/for-institutions",
                cta: "Information for institutions",
              },
            ].map((b) => (
              <div key={b.title} className="border-primary border-[6px] p-8 sm:p-10">
                <h3 className="text-[1.75rem] leading-tight font-bold tracking-[-0.015em]">
                  {b.title}
                </h3>
                <HeadingRule className="mt-5" />
                <p className="text-fg-muted mt-5 leading-relaxed">{b.body}</p>
                <ButtonLink href={b.href} className="mt-7" variant="primary">
                  {b.cta}
                </ButtonLink>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
