import Link from "next/link";
import { sql } from "drizzle-orm";
import { ArrowRight, FileCheck2, Search, ShieldCheck, Table2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/session";
import { Input } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";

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
      records: string;
    }>(sql`
      select (select count(*)::int from law_schools where directory_status = 'active') as schools,
        (select max(report_year) from admissions_statistics where verification_status = 'verified') as y509,
        (select min(report_year) from admissions_statistics where verification_status = 'verified') as min509,
        (select max(graduation_year) from employment_reports where verification_status = 'verified') as yemp,
        (select min(graduation_year) from employment_reports where verification_status = 'verified') as minemp,
        (select max(report_year) from bar_passage_reports where verification_status = 'verified') as ybar,
        ((select count(*) from admissions_statistics) + (select count(*) from employment_outcomes) + (select count(*) from bar_passage_reports) + (select count(*) from tuition_costs))::text as records`);
    return r.rows[0] ?? null;
  } catch (err) {
    console.error("Home stats unavailable", err instanceof Error ? err.message : "unknown");
    return null;
  }
}

export default async function HomePage() {
  const [s, user] = await Promise.all([stats(), getSessionUser()]);
  return (
    <div>
      <section className="border-border bg-surface border-b">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:py-20">
          <div>
            <p className="text-primary text-sm font-semibold tracking-wide uppercase">
              Law school research, with sources
            </p>
            <h1 className="mt-3 text-4xl leading-tight font-semibold sm:text-5xl">
              Plan every law school application from one calm, private workspace.
            </h1>
            <p className="text-fg-muted mt-4 max-w-xl text-lg">
              Compare ABA-approved schools using official disclosures — admissions statistics,
              tuition, scholarships, employment and bar passage — then track essays, recommenders,
              deadlines, decisions and offers without a spreadsheet.
            </p>
            <form
              action="/schools"
              method="get"
              role="search"
              className="mt-6 flex max-w-xl flex-col gap-2 sm:flex-row"
            >
              <label htmlFor="home-q" className="sr-only">
                Search law schools
              </label>
              <div className="relative flex-1">
                <Search
                  className="text-fg-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                  aria-hidden
                />
                <Input
                  id="home-q"
                  name="q"
                  placeholder="Try “part-time schools in California”"
                  className="h-12 pl-9 text-base"
                />
              </div>
              <button className="bg-primary text-on-primary hover:bg-primary-strong h-12 rounded-lg px-6 font-medium">
                Search
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              {user ? (
                <Link
                  href="/dashboard"
                  className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                >
                  Go to your dashboard <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              ) : (
                <Link
                  href="/sign-up"
                  className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                >
                  Create a free account <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              )}
              <Link href="/methodology" className="text-fg-muted hover:text-fg hover:underline">
                How our data works
              </Link>
            </div>
          </div>
          <div className="border-border bg-bg self-center rounded-2xl border p-6">
            <p className="text-fg-muted text-xs font-semibold tracking-wide uppercase">
              In the database right now
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-5">
              <div>
                <dt className="text-fg-muted text-sm">ABA-approved J.D. schools</dt>
                <dd className="num font-serif text-4xl font-semibold">{s?.schools ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-fg-muted text-sm">Standard 509 report years</dt>
                <dd className="num font-serif text-4xl font-semibold">
                  {s?.min509 && s?.y509 ? `${s.min509}–${String(s.y509).slice(2)}` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted text-sm">Employment data, graduating classes</dt>
                <dd className="num font-serif text-4xl font-semibold">
                  {s?.minemp && s?.yemp ? `${s.minemp}–${String(s.yemp).slice(2)}` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted text-sm">Latest bar-passage report</dt>
                <dd className="num font-serif text-4xl font-semibold">{s?.ybar ?? "—"}</dd>
              </div>
            </dl>
            <p className="text-fg-muted mt-5 text-xs">
              Counts are live from PreLaw Advisor&rsquo;s database. Every figure links to the
              official document it came from.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 className="text-3xl font-semibold">What you can do</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: <Table2 className="h-6 w-6" aria-hidden />,
              title: "Research with real numbers",
              body: "Filter and sort schools by published LSAT and GPA percentiles, tuition, grants, employment categories and bar passage — for any year back to 2017.",
              href: "/schools",
              cta: "Browse schools",
            },
            {
              icon: <FileCheck2 className="h-6 w-6" aria-hidden />,
              title: "Run your applications",
              body: "Checklists built from verified requirements, reusable essays with version history, a recommender tracker, deadlines calendar and private document storage.",
              href: user ? "/applications" : "/sign-up",
              cta: user ? "Open applications" : "Start free",
            },
            {
              icon: <ShieldCheck className="h-6 w-6" aria-hidden />,
              title: "Trust what you read",
              body: "Every number carries its source, year and verification status. We show “not published” instead of guessing, and we never estimate your chances.",
              href: "/methodology",
              cta: "Read the methodology",
            },
          ].map((f) => (
            <div key={f.title} className="border-border bg-surface rounded-xl border p-6">
              <div className="text-primary-strong">{f.icon}</div>
              <h3 className="mt-3 text-xl font-semibold">{f.title}</h3>
              <p className="text-fg-muted mt-2 text-sm">{f.body}</p>
              <Link
                href={f.href}
                className="text-fg hover:text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium hover:underline"
              >
                {f.cta} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="border-border bg-surface border-y">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold">Percentiles, not predictions</h2>
            <p className="text-fg-muted mt-3">
              Add your LSAT and GPA privately and every school page shows where your numbers fall
              relative to the published 25th, 50th and 75th percentiles of its last entering class —
              labelled plainly, like “between the median and the 75th percentile”. We don&rsquo;t
              turn that into a probability, because published statistics can&rsquo;t tell anyone
              their odds.
            </p>
          </div>
          <div className="flex items-center">
            <ButtonLink href={user ? "/profile" : "/sign-up"} size="lg">
              {user ? "Update your profile" : "Create your free workspace"}
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
