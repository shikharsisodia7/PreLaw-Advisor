import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";

export const metadata: Metadata = { title: "Data sources & methods" };
export const dynamic = "force-dynamic";

export default async function MethodologyPage() {
  const cycle = currentCycle().label;
  let latest: {
    runs: { job: string; finished_at: string | null; status: string }[];
    pending: number;
  } = { runs: [], pending: 0 };
  try {
    const db = getDb();
    const runs = await db.execute<{ job: string; finished_at: string | null; status: string }>(sql`
      select distinct on (job) job, finished_at::text, status from ingestion_runs where dry_run = false order by job, started_at desc`);
    const pending = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from candidate_changes where status = 'pending'`,
    );
    latest = { runs: runs.rows, pending: pending.rows[0]?.n ?? 0 };
  } catch {
    /* page still renders the methodology without live status */
  }
  return (
    <article className="prose-sm mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">Data sources &amp; methods</h1>
      <p className="text-fg-muted">
        Accuracy and provenance are the core of PreLaw Advisor. This page explains where each number
        comes from, how it is checked, and what we do when information is missing.
      </p>
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Sources</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>
            <strong>ABA Council-approved law schools</strong> — the American Bar Association&rsquo;s
            official lists of approved and provisionally approved schools, including probation and
            teach-out markers, part-time programs and distance-education J.D. programs. This is the
            authority for which schools appear and their accreditation status.
          </li>
          <li>
            <strong>ABA Required Disclosures (Standard 509)</strong> — admissions statistics,
            tuition and fees, living-expense estimates, grants and conditional scholarships,
            enrollment, attrition, transfers, faculty and curriculum, downloaded as the ABA&rsquo;s
            official compilation files. Imported for report years 2017 onward.
          </li>
          <li>
            <strong>ABA employment outcomes</strong> — every category of the ABA Employment
            Questionnaire for each graduating class, kept exactly as reported (never merged).
          </li>
          <li>
            <strong>ABA bar-passage outcomes</strong> — first-time passage (with per-jurisdiction
            detail and the weighted jurisdiction average) and two-year ultimate passage, shown as
            separate measures.
          </li>
          <li>
            <strong>Law schools&rsquo; official websites</strong> — cycle-specific application
            requirements and deadlines. Values extracted from school websites are reviewed against
            the page before publication.
          </li>
        </ul>
        <p className="text-fg-muted text-sm">
          We do not scrape commercial ranking sites, do not publish rankings, and do not copy
          LSAC&rsquo;s proprietary data.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">How values are checked</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>
            Every retrieved document is stored with its URL, retrieval time, content hash and the
            parser version that read it.
          </li>
          <li>
            Deterministic checks run before anything is published: LSAT scores between 120 and 180;
            GPAs between 0 and 4.33; percentiles in order (25th ≤ median ≤ 75th); percentages
            between 0 and 100; non-negative costs; employment categories summing to total graduates;
            bar passers not exceeding takers and matching the stated pass rate; grant buckets
            summing to recipients.
          </li>
          <li>
            A record that fails any check is not published. It waits in an administrator review
            queue with the failing rule attached.{" "}
            {latest.pending
              ? `${latest.pending.toLocaleString("en-US")} items are waiting right now.`
              : ""}
          </li>
          <li>
            New reports never overwrite old ones: each year and each application cycle is stored
            separately, and every change to a published value is recorded with its old value, new
            value and source.
          </li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Missing information</h2>
        <p className="text-sm">
          Missing values are never shown as zero. You&rsquo;ll see <em>Not published</em> (the
          source has no data), <em>Not reported</em> (the source row exists but left the field
          blank), <em>Not applicable</em> (for example, part-time statistics at a school without a
          part-time program), <em>Not yet verified</em>, or <em>Parsing failed</em>.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Application cycles</h2>
        <p className="text-sm">
          The current cycle is <strong>{cycle}</strong> (applying now to start in fall{" "}
          {cycle.slice(5)}). Each school&rsquo;s ABA report also states an application deadline and
          fee; because a report published in year N covers the {`N–N+1`} cycle, we show those
          figures as the prior cycle&rsquo;s values rather than presenting them as current.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Calculations</h2>
        <p className="text-sm">
          A few figures are PreLaw Advisor arithmetic and are labelled as such — for example,
          full-time long-term bar-passage-required jobs as a share of graduates, or a cost estimate
          that adds tuition, fees and the school&rsquo;s living-expense estimate. We never estimate
          admission chances.
        </p>
      </section>
      {latest.runs.length ? (
        <section className="space-y-2">
          <h2 className="text-2xl font-semibold">Latest data refresh</h2>
          <ul className="text-sm">
            {latest.runs.map((r) => (
              <li key={r.job}>
                {r.job}:{" "}
                {r.finished_at
                  ? new Date(r.finished_at).toLocaleString("en-US", { dateStyle: "medium" })
                  : "in progress"}{" "}
                ({r.status})
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
