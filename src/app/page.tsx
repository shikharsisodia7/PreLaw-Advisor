import Link from "next/link";
import { sql } from "drizzle-orm";
import { ArrowRight, Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { featuredAreas, taxonomyCounts } from "@/server/taxonomy";
import { medianLsats, schoolsByState, upcomingDeadlines } from "@/server/home";
import { worldSummary } from "@/server/world";
import { LogoMark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { UsTileMap } from "@/components/data/us-tile-map";
import { LsatHistogram } from "@/components/data/lsat-histogram";
import { CTASection } from "@/components/editorial/layout";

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

const daysUntil = (iso: string) => {
  const t = new Date(`${iso}T00:00:00Z`).getTime();
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((t - today) / 86_400_000);
};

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

  return (
    <div>
      {/* Hero */}
      <section className="field-hero">
        <div className="page-x grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-center lg:gap-16">
          <div>
            <h1 className="t-display">Choose your law school with the facts in front of you.</h1>
            <p className="t-lead mt-5 max-w-2xl text-white/95">
              Every ABA-approved law school, side by side, from the schools&rsquo; own official
              disclosures. Each figure names its source and year, and where a school has not
              published something, we say so.
            </p>
            <form action="/schools" method="get" role="search" className="mt-8 max-w-xl">
              <label htmlFor="home-q" className="sr-only">
                Search the directory
              </label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[#565656]"
                    aria-hidden
                  />
                  <input
                    id="home-q"
                    name="q"
                    type="search"
                    placeholder="Try “part-time schools in California”"
                    className="h-12 w-full rounded-md border-2 border-white bg-white py-0 pr-4 pl-11 text-base text-[#1f1f1f] placeholder:text-[#565656]"
                  />
                </div>
                <button className="pill-light inline-flex h-12 items-center rounded-md px-6 font-bold hover:opacity-90">
                  Search
                </button>
              </div>
            </form>
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[0.9375rem]">
              <Link href="/schools" className="font-bold underline underline-offset-4">
                Browse all {s?.schools ?? ""} schools
              </Link>
              <Link href="/compare" className="font-bold underline underline-offset-4">
                Compare schools
              </Link>
              <Link href="/world" className="font-bold underline underline-offset-4">
                Schools worldwide
              </Link>
            </p>
          </div>
          <div className="hidden justify-self-center lg:block">
            <div className="rounded-full bg-white p-2.5">
              <LogoMark size={250} title="PreLaw Advisor seal" className="!bg-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* The field in the data */}
      <section aria-labelledby="field-h" className="bg-bg">
        <div className="page-x py-14 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="field-h" className="t-h2 max-w-2xl">
              {s?.schools ?? "All"} schools, in two pictures
            </h2>
            <p className="text-fg-muted max-w-md text-[0.9375rem]">
              Both are drawn from the schools&rsquo; latest published disclosures. They describe
              schools and past classes, not anyone&rsquo;s chances.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div>
              <h3 className="t-h3">Where the schools are</h3>
              <div className="mt-4 max-w-2xl">
                <UsTileMap counts={byState} />
              </div>
            </div>
            <div>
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
                  <div key={k}>
                    <dt className="t-eyebrow text-fg-muted">{k}</dt>
                    <dd className="num mt-1 font-serif text-xl font-semibold">{v}</dd>
                    <dd className="t-meta">{note}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Coming up */}
      <section aria-labelledby="soon-h" className="bg-band-warm border-border-strong border-y">
        <div className="page-x grid gap-x-12 gap-y-8 py-14 sm:py-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <div>
            <h2 id="soon-h" className="t-h2">
              Coming up in the {cycle.label} cycle
            </h2>
            {deadlines.length ? (
              <ol className="border-rule mt-6 border-t-2">
                {deadlines.map((d) => {
                  const days = daysUntil(d.on);
                  return (
                    <li
                      key={`${d.slug}-${d.kind}-${d.on}`}
                      className="border-border grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b py-3"
                    >
                      <time
                        dateTime={d.on}
                        className="num font-serif text-lg leading-tight font-semibold"
                      >
                        {formatDateOnly(d.on, { short: true }).replace(/, \d{4}$/, "")}
                        <span className="text-fg-muted block font-sans text-xs font-normal">
                          {d.on.slice(0, 4)}
                        </span>
                      </time>
                      <span className="min-w-0">
                        <Link
                          href={`/schools/${d.slug}?tab=requirements`}
                          className="hover:text-primary font-semibold"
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
                        {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-fg-muted mt-6">
                No verified deadlines are upcoming right now. Each school&rsquo;s requirements page
                lists what it has published.
              </p>
            )}
            <p className="t-meta mt-4 max-w-xl">
              Only deadlines a reviewer has verified against the school&rsquo;s own page are shown.
              Confirm dates with the school before you rely on them.
            </p>
          </div>
          <div className="lg:pt-14">
            <div className="card-note p-6">
              <h3 className="t-h3">Keep your own dates in one place</h3>
              <p className="text-fg-muted mt-2">
                Save schools, and their verified deadlines, essays and recommenders sit in a private
                workspace with a calendar you can export.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <ButtonLink href={user ? "/dashboard" : "/sign-up"}>
                  {user ? "Open my workspace" : "Create an account"}
                </ButtonLink>
                <ButtonLink href="/planner" variant="secondary">
                  See the planner
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Areas of law */}
      {areas.length ? (
        <section aria-labelledby="areas-h" className="bg-bg">
          <div className="page-x py-14 sm:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="areas-h" className="t-h2 max-w-2xl">
                Law is many professions
              </h2>
              <Link
                href="/areas-of-law"
                className="text-primary inline-flex items-center gap-2 font-bold underline decoration-2 underline-offset-4"
              >
                All {counts?.areas ?? ""} areas of law
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <p className="text-fg-muted mt-3 max-w-2xl">
              Read what lawyers in a field do, and see which schools publish a clinic, certificate
              or concentration in it.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {areas.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/areas-of-law/${a.slug}`}
                    className="border-border-strong hover:border-primary hover:text-primary inline-flex rounded-md border px-3.5 py-2 text-[0.9375rem] font-semibold"
                  >
                    {a.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* Sources */}
      <section aria-labelledby="data-h" className="bg-[#1f1f1f] text-white">
        <div className="page-x grid gap-x-16 gap-y-8 py-14 sm:py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div>
            <h2 id="data-h" className="t-h2">
              Official records, with their sources.
            </h2>
            <Link
              href="/methodology"
              className="mt-5 inline-flex items-center gap-2 font-bold underline decoration-2 underline-offset-4"
            >
              Read the methodology
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-3">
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
            ].map(([t, d]) => (
              <div key={t} className="border-t border-white/25 pt-4">
                <dt className="font-serif text-xl font-semibold">{t}</dt>
                <dd className="mt-1.5 text-[0.9375rem] text-white/80">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <CTASection
        title="Start with the schools. The rest follows."
        actions={
          <>
            <ButtonLink href="/schools" size="lg" variant="inverse">
              Explore law schools
            </ButtonLink>
            <ButtonLink href="/world" size="lg" variant="secondary">
              {world
                ? `${world.schools.toLocaleString("en-US")} schools worldwide`
                : "Schools worldwide"}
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
