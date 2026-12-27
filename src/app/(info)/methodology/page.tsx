import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { publicExecute } from "@/lib/public-cache";

import { currentCycle } from "@/lib/cycles";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { CIP_SOURCE_URL } from "@/lib/taxonomy/cip";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";

/** Pipeline status changes often enough that an hour-old copy is the right trade. */
const HOUR = 60 * 60;

export const metadata: Metadata = {
  title: "Data sources & methods",
  description:
    "Where each figure on PreLaw Advisor comes from, how it is checked, and what is shown when a school has not published something.",
};
export const dynamic = "force-dynamic";

const JOB_NAMES: Record<string, string> = {
  schools: "ABA list of approved schools",
  aba509: "Standard 509 disclosures",
  employment: "Employment outcomes",
  bar: "Bar passage outcomes",
  admissions: "School admissions pages",
  programs: "School program pages",
  practice_areas: "Areas of law",
  majors: "Undergraduate fields of study",
  verify: "Consistency checks",
};

const STATUS_NAMES: Record<string, string> = {
  succeeded: "completed",
  partial: "completed; some schools could not be reached",
  failed: "did not complete",
  running: "in progress",
};

const STATE_NOTES: Record<keyof typeof COVERAGE_STATE_LABELS, string> = {
  verified_present: "The value was read from an official source and reviewed.",
  verified_not_published: "We checked the official source and the school does not publish it.",
  verified_not_applicable:
    "The item does not apply, for example a school on a teach-out plan that admits no new class.",
  verified_rolling_no_fixed_deadline:
    "The school states that it admits on a rolling basis and publishes no fixed deadline. No date is shown.",
  verified_source_unavailable: "No official source exists for this item.",
  retrieval_blocked: "The school's site refuses automated retrieval or could not be reached.",
  pending_review: "A value was read from the school's site and is waiting for review.",
  parse_failed: "The official page was retrieved but the item could not be read from it.",
  stale: "The value was verified for an earlier cycle and has not been confirmed for this one.",
};

/** Label and value rows, used for the coverage states and the refresh log. */
const rowsClass =
  "border-border border-t text-base [&>div]:border-border [&>div]:grid [&>div]:gap-x-6 [&>div]:gap-y-1 [&>div]:border-b [&>div]:py-3 sm:[&>div]:grid-cols-[15rem_minmax(0,1fr)] [&_dd]:text-fg-muted [&_dt]:font-bold";

/** " N items are waiting now." after the review-queue sentence, or nothing when the queue is empty. */
function pendingNote(pending: number): string {
  if (!pending) return "";
  return ` ${pending.toLocaleString("en-US")} ${pending === 1 ? "item is" : "items are"} waiting now.`;
}

export default async function MethodologyPage() {
  const cycle = currentCycle().label;
  let latest: {
    runs: { job: string; finished_at: string | null; status: string }[];
    pending: number;
  } = { runs: [], pending: 0 };
  try {
    const runs = await publicExecute<{ job: string; finished_at: string | null; status: string }>(
      sql`
      select distinct on (job) job, finished_at::text, status from ingestion_runs where dry_run = false order by job, started_at desc`,
      HOUR,
    );
    const pending = await publicExecute<{ n: number }>(
      sql`select count(*)::int as n from candidate_changes where status = 'pending'`,
      HOUR,
    );
    latest = { runs: runs.rows, pending: pending.rows[0]?.n ?? 0 };
  } catch {
    /* page still renders the methodology without live status */
  }
  const runs = latest.runs.filter((r) => JOB_NAMES[r.job]);
  const toc = [
    { id: "sources", label: "Sources" },
    { id: "checks", label: "How values are checked" },
    { id: "programs", label: "School programs" },
    { id: "areas", label: "Areas of law" },
    { id: "majors", label: "Undergraduate majors" },
    { id: "missing", label: "When something is missing" },
    { id: "cycles", label: "Application cycles" },
    { id: "calculations", label: "Calculations" },
    ...(runs.length ? [{ id: "refresh", label: "Latest data refresh" }] : []),
  ];
  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/about", label: "About" },
          { label: "Data & methodology" },
        ]}
        title="Data sources & methods"
        lead="This page explains where each figure comes from, how it is checked before it is published, and what you see when a school has not published something."
      />
      <DocLayout
        toc={toc}
        nav={
          <SectionNav
            title="About"
            label="About pages"
            links={ABOUT_LINKS}
            current="/methodology"
          />
        }
      >
        <DocSection id="sources" title="Sources">
          <ul>
            <li>
              <strong>ABA Council list of approved law schools.</strong> The American Bar
              Association&rsquo;s official lists of approved and provisionally approved schools,
              including probation and teach-out markers, part-time programs and distance-education
              J.D. programs. This list decides which schools appear and their accreditation status.
            </li>
            <li>
              <strong>ABA Required Disclosures (Standard 509).</strong> Admissions statistics,
              tuition and fees, living-expense estimates, grants and conditional scholarships,
              enrollment, attrition, transfers, faculty and curriculum. Imported for report years
              2017 onward.
            </li>
            <li>
              <strong>ABA employment outcomes.</strong> Every category of the ABA Employment
              Questionnaire for each graduating class, kept as reported.
            </li>
            <li>
              <strong>ABA bar passage outcomes.</strong> First-time passage, with each jurisdiction
              and the weighted jurisdiction average, and two-year ultimate passage, shown as
              separate measures.
            </li>
            <li>
              <strong>Each law school&rsquo;s own website.</strong> Requirements and deadlines for
              the current cycle, and the school&rsquo;s clinics, certificates, concentrations,
              centers, journals and joint degrees.
            </li>
            <li>
              <strong>NCES Classification of Instructional Programs.</strong> The federal list of
              fields of study, 2020 edition, used for undergraduate majors.
            </li>
          </ul>
          <p>
            We do not use commercial ranking sites or admissions summaries, we do not publish
            rankings, and we do not copy LSAC&rsquo;s data.
          </p>
        </DocSection>

        <DocSection id="checks" title="How values are checked">
          <ul>
            <li>
              Every retrieved document is stored with its address, retrieval time and a fingerprint
              of its content, so a published value can be traced to the page it came from.
            </li>
            <li>
              Checks run before anything is published: LSAT scores between 120 and 180, GPAs between
              0 and 4.33, percentiles in order, percentages between 0 and 100, employment categories
              that add up to total graduates, and bar passers that do not exceed takers.
            </li>
            <li>
              A record that fails a check is held for review and is not published.
              {pendingNote(latest.pending)}
            </li>
            <li>
              Anything read from a school&rsquo;s website is reviewed against the page before it is
              published. Nothing from a school site is published automatically.
            </li>
            <li>
              A new report never replaces an old one. Each year and each application cycle is kept,
              and every change to a published value is recorded with its old value, new value and
              source.
            </li>
          </ul>
        </DocSection>

        <DocSection id="programs" title="School programs">
          <p>
            Program lists come only from pages on the law school&rsquo;s own site. A program is
            published when the school names it as a specific clinic, certificate, concentration,
            center, journal, externship or degree. Headings, news items, course titles, student
            organizations and programs that belong to another part of the university are left out. A
            list may be incomplete, and a program missing here may still exist.
          </p>
          <p>
            J.D. formats (full-time, part-time, distance education) come from the ABA
            Council&rsquo;s lists. The ABA approves J.D. programs. It does not approve or accredit
            other degrees, such as the LL.M. or a master&rsquo;s degree for non-lawyers.{" "}
            <Link href="/degrees" className="link">
              What each degree and format means
            </Link>
            .
          </p>
        </DocSection>

        <DocSection id="areas" title="Areas of law">
          <p>
            The catalog of areas is PreLaw Advisor&rsquo;s own, written from public descriptions by
            LSAC, ABA sections and federal agencies, which are cited on each area&rsquo;s page.
            Areas overlap, and the catalog is not exhaustive.
          </p>
          <p>
            A school appears under an area only when a verified program on its own site names that
            area, such as an immigration clinic or a certificate in health law. A keyword match
            alone is never enough: each proposed link is reviewed, and links that rest on a general
            word are rejected. Schools are listed alphabetically. Appearing under an area is not a
            ranking and does not mean a school is strong or weak in it.
          </p>
        </DocSection>

        <DocSection id="majors" title="Undergraduate majors">
          <p>
            Majors use the{" "}
            <a href={CIP_SOURCE_URL} className="link" rel="noopener noreferrer">
              NCES CIP 2020
            </a>{" "}
            list so that the same field is written the same way. You can also type a major that is
            not on the list, and it is kept as you wrote it. Law schools admit students from every
            major. Your major is never used to estimate your chances.
          </p>
        </DocSection>

        <DocSection id="missing" title="When something is missing">
          <p>
            A missing value is never shown as zero and never estimated. For admissions requirements
            and program lists, each school carries one of these states:
          </p>
          <dl className={rowsClass}>
            {(Object.keys(COVERAGE_STATE_LABELS) as (keyof typeof COVERAGE_STATE_LABELS)[]).map(
              (k) => (
                <div key={k}>
                  <dt>{COVERAGE_STATE_LABELS[k]}</dt>
                  <dd>{STATE_NOTES[k]}</dd>
                </div>
              ),
            )}
          </dl>
          <p>
            When a school&rsquo;s current requirements have not been verified, its profile says so
            and links to the school&rsquo;s admissions page. Always confirm requirements and
            deadlines with the school before you apply.
          </p>
        </DocSection>

        <DocSection id="cycles" title="Application cycles">
          <p>
            The current cycle is <strong>{cycle}</strong>, for students starting in fall{" "}
            {cycle.slice(5)}. A school&rsquo;s ABA report also states a deadline and fee, but a
            report published in one year describes the cycle that has just ended. Those figures are
            labelled as the prior cycle&rsquo;s values.
          </p>
        </DocSection>

        <DocSection id="calculations" title="Calculations">
          <p>
            A few figures are PreLaw Advisor&rsquo;s arithmetic and are labelled where they appear.
            Examples are full-time, long-term, bar-passage-required jobs as a share of graduates,
            and a cost estimate that adds tuition, fees and the school&rsquo;s living-expense
            estimate. We do not estimate anyone&rsquo;s chances of admission.
          </p>
        </DocSection>

        {runs.length ? (
          <DocSection id="refresh" title="Latest data refresh">
            <dl className={rowsClass}>
              {runs.map((r) => (
                <div key={r.job}>
                  <dt>{JOB_NAMES[r.job]}</dt>
                  <dd>
                    {r.finished_at
                      ? new Date(r.finished_at).toLocaleString("en-US", { dateStyle: "long" })
                      : "In progress"}
                    {STATUS_NAMES[r.status] && r.status !== "succeeded"
                      ? ` (${STATUS_NAMES[r.status]})`
                      : ""}
                  </dd>
                </div>
              ))}
            </dl>
          </DocSection>
        ) : null}
      </DocLayout>
    </div>
  );
}
