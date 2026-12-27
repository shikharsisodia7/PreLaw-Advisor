import type { Metadata } from "next";
import Link from "next/link";
import { inArray, sql } from "drizzle-orm";
import { lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { deadlineAbsenceLabel } from "@/lib/coverage-text";
import { countWithShare, testPolicyLine } from "@/lib/school-compare";
import { BAND_SHORT, positionAgainst } from "@/lib/positioning";
import { getSessionUser } from "@/lib/session";
import { factSourcesFor, sourcesFor, userContextForSchool, type FactKey } from "@/server/school";
import { stateName } from "@/lib/geo";
import { AccreditationBadge } from "@/components/schools/accreditation-badge";
import { CompareTray } from "@/components/schools/compare-store";
import {
  CompareTable,
  type CompareColumn,
  type CompareSection,
} from "@/components/schools/compare-table";
import { fmt } from "@/components/data/value";
import { SourceCitation, type SourceRef } from "@/components/data/source";
import { MiniRange } from "@/components/data/mini-range";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink } from "@/components/ui/button";
import { PageMasthead } from "@/components/editorial/layout";
import { CompareCharts } from "@/components/data/compare-charts";
import { publicExecute, publicQuery } from "@/lib/public-cache";

export const metadata: Metadata = {
  title: "Compare schools",
  description: "Compare up to four law schools side by side using official, source-cited data.",
};
export const dynamic = "force-dynamic";

type Row = Record<string, string | number | boolean | null>;

const CATEGORIES = [
  { key: "basics", label: "Location & program" },
  { key: "admissions", label: "Admissions statistics" },
  { key: "enrollment", label: "Enrollment" },
  { key: "deadlines", label: "Deadlines & fees" },
  { key: "costs", label: "Costs & aid" },
  { key: "outcomes", label: "Employment" },
  { key: "bar", label: "Bar passage" },
  { key: "programs", label: "Programs & areas of law" },
  { key: "you", label: "Your positioning" },
] as const;

export default async function ComparePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const sp = await searchParams;
  const raw = (Array.isArray(sp.schools) ? sp.schools[0] : sp.schools) ?? "";
  const slugs = [
    ...new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9-]{1,120}$/.test(s)),
    ),
  ].slice(0, 4);
  const hiddenRaw = (Array.isArray(sp.hide) ? sp.hide[0] : sp.hide) ?? "";
  const hidden = new Set(hiddenRaw.split(",").filter(Boolean));
  if (slugs.length === 0) {
    return (
      <>
        <PageMasthead
          tone="slate"
          title="Compare schools"
          lead="Put up to four schools side by side: admissions figures, cost, employment and bar passage, each from its official source."
          breadcrumbs={[{ href: "/", label: "Home" }, { label: "Compare schools" }]}
        />
        <div className="page-x py-10 sm:py-14">
          <EmptyState
            title="Pick schools to compare"
            action={<ButtonLink href="/schools">Open the directory</ButtonLink>}
          >
            Use “Compare” on up to four schools in the directory or on school pages.
          </EmptyState>
          <CompareTray />
        </div>
      </>
    );
  }
  const db = getDb();
  const schools = await publicQuery(
    db
      .select({ id: lawSchools.id, slug: lawSchools.slug })
      .from(lawSchools)
      .where(inArray(lawSchools.slug, slugs)),
  );
  const ordered = slugs
    .map((s) => schools.find((x) => x.slug === s))
    .filter((x): x is { id: string; slug: string } => !!x);
  const dir = ordered.length
    ? (
        await publicExecute<Row>(
          sql`select * from school_directory where id in (${sql.join(
            ordered.map((o) => sql`${o.id}::uuid`),
            sql`, `,
          )})`,
        )
      ).rows
    : [];
  const cycle = currentCycle().label;
  const deadlines = ordered.length
    ? (
        await publicExecute<{
          law_school_id: string;
          label: string;
          deadline_date: string;
          snapshot_id: string | null;
          verified_at: string | Date | null;
        }>(sql`
          select d.law_school_id, d.label, d.deadline_date::text, d.snapshot_id, d.verified_at
          from application_deadlines d join admissions_cycles c on c.id = d.cycle_id
          where c.label = ${cycle} and d.verification_status = 'verified' and d.law_school_id in (${sql.join(
            ordered.map((o) => sql`${o.id}::uuid`),
            sql`, `,
          )}) order by d.deadline_date`)
      ).rows
    : [];
  const living = ordered.length
    ? (
        await publicExecute<{ law_school_id: string; amount: string }>(sql`
          select distinct on (law_school_id) law_school_id, amount::text from cost_of_attendance_components
          where component = 'living_off_campus' and verification_status = 'verified' and law_school_id in (${sql.join(
            ordered.map((o) => sql`${o.id}::uuid`),
            sql`, `,
          )})
          order by law_school_id, academic_year desc`)
      ).rows
    : [];
  const idList = sql.join(
    ordered.map((o) => sql`${o.id}::uuid`),
    sql`, `,
  );
  const [
    programCounts,
    areaRows,
    condRows,
    enrollRows,
    coverageRows,
    testRows,
    transferRows,
    facultyRows,
  ] = ordered.length
    ? await Promise.all([
        publicExecute<{ law_school_id: string; kind: string; n: number }>(sql`
          select law_school_id, kind, count(*)::int as n from programs
          where verification_status = 'verified' and status = 'active' and law_school_id in (${idList})
          group by 1, 2`),
        publicExecute<{ law_school_id: string; name: string; slug: string }>(sql`
          select distinct e.law_school_id, coalesce(pa.name, a.name) as name, coalesce(pa.slug, a.slug) as slug
          from school_practice_area_evidence e
          join practice_areas a on a.id = e.practice_area_id
          left join practice_areas pa on pa.id = a.parent_id
          where e.law_school_id in (${idList})
          order by 2`),
        publicExecute<{
          law_school_id: string;
          received: number | null;
          reduced: number | null;
        }>(sql`
          select distinct on (law_school_id) law_school_id, students_receiving as received,
            reduced_or_eliminated as reduced
          from conditional_scholarship_statistics
          where verification_status = 'verified' and law_school_id in (${idList})
          order by law_school_id, report_year desc, academic_year desc`),
        publicExecute<{ law_school_id: string; total_jd: number | null; report_year: number }>(sql`
          select distinct on (law_school_id) law_school_id, total_jd, report_year
          from enrollment_statistics
          where verification_status = 'verified' and law_school_id in (${idList})
          order by law_school_id, report_year desc`),
        // Why a current-cycle value is absent (rolling admission, unread page…).
        publicExecute<{ law_school_id: string; dimension: string; state: string }>(sql`
          select s.law_school_id, s.dimension, s.state from school_coverage_states s
          left join admissions_cycles c on c.id = s.cycle_id
          where (c.label = ${cycle} or s.cycle_id is null) and s.law_school_id in (${idList})`),
        publicExecute<{ law_school_id: string; test: string; accepted: boolean | null }>(sql`
          select t.law_school_id, t.test::text as test, t.accepted from test_policies t
          join admissions_cycles c on c.id = t.cycle_id
          where c.label = ${cycle} and t.verification_status = 'verified' and t.law_school_id in (${idList})`),
        publicExecute<{
          law_school_id: string;
          transfers_in: number | null;
          report_year: number;
        }>(sql`
          select distinct on (law_school_id) law_school_id, transfers_in, report_year
          from transfer_statistics
          where verification_status = 'verified' and law_school_id in (${idList})
          order by law_school_id, report_year desc`),
        publicExecute<{
          law_school_id: string;
          full_time_faculty: number | null;
          report_year: number;
        }>(sql`
          select distinct on (law_school_id) law_school_id, full_time_faculty, report_year
          from faculty_statistics
          where verification_status = 'verified' and law_school_id in (${idList})
          order by law_school_id, report_year desc`),
      ]).then((r) => r.map((x) => x.rows))
    : [[], [], [], [], [], [], [], []];
  const coverageFor = (id: unknown, dimension: string) =>
    (coverageRows as { law_school_id: string; dimension: string; state: string }[]).find(
      (r) => r.law_school_id === id && r.dimension === dimension,
    )?.state;
  /** The latest verified 509 count for a school, with the report year beneath. */
  const latestCount = (
    rows: unknown,
    id: unknown,
    field: "transfers_in" | "full_time_faculty",
  ): React.ReactNode => {
    const r = (rows as Record<string, number | string | null>[]).find(
      (x) => x.law_school_id === id,
    );
    if (r?.[field] === null || r?.[field] === undefined) return dash;
    return (
      <>
        {fmt.int(Number(r[field]))}
        <span className="t-meta block">{r.report_year} ABA report</span>
      </>
    );
  };
  const kindCount = (id: unknown, kinds: string[]) =>
    (programCounts as { law_school_id: string; kind: string; n: number }[])
      .filter((p) => p.law_school_id === id && kinds.includes(p.kind))
      .reduce((a, b) => a + b.n, 0);
  const [factSources, deadlineSources] = await Promise.all([
    factSourcesFor(
      ordered.map((o) => o.id),
      cycle,
    ),
    sourcesFor(deadlines.map((d) => d.snapshot_id)),
  ]);
  const user = await getSessionUser();
  const ctxs = user
    ? await Promise.all(ordered.map((o) => userContextForSchool(user.id, o.id)))
    : null;
  const cols = ordered
    .map((o, i) => ({ d: dir.find((r) => r.id === o.id)!, ctx: ctxs?.[i] ?? null }))
    .filter((c) => c.d);

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const dash = <span className="text-fg-muted italic">Not reported</span>;
  const undetermined = <span className="text-fg-muted italic">Not yet determined</span>;
  const yesNo = (v: unknown) => {
    if (v === null || v === undefined) return undetermined;
    return v ? "Yes" : "No";
  };
  // Zero verified programs is not evidence that a school has none: the crawl may be incomplete.
  // When the school's program pages could not be read, say so: that is not "none".
  const noneVerified = (id: unknown) => {
    const state = coverageFor(id, "programOfferings");
    const unread = state === "retrieval_blocked" || state === "parse_failed";
    return (
      <span className="text-fg-muted italic">
        {unread ? "None verified yet (school site could not be read)" : "None verified yet"}
      </span>
    );
  };
  const pct = (v: unknown) => (num(v) === null ? dash : fmt.pct(num(v)!));
  const usd = (v: unknown) => (num(v) === null ? dash : fmt.usd(num(v)!));

  type Col = (typeof cols)[number];
  type Line = {
    label: string;
    render: (c: Col) => React.ReactNode;
    note?: string;
    /** The document behind the figure; cited under every value that is shown. */
    fact?: FactKey | ((c: Col) => SourceRef | undefined);
  };
  const sourceOf = (line: Line, c: Col): SourceRef | undefined => {
    if (typeof line.fact === "function") return line.fact(c);
    return line.fact ? factSources.get(String(c.d.id))?.get(line.fact) : undefined;
  };
  const sections: Record<(typeof CATEGORIES)[number]["key"], Line[]> = {
    basics: [
      {
        label: "Location",
        fact: "identity",
        render: (c) => [c.d.city, c.d.state].filter(Boolean).join(", ") || dash,
      },
      {
        label: "Institution type",
        fact: "identity",
        render: (c) =>
          c.d.institution_type
            ? String(c.d.institution_type).replace(/^\w/, (m) => m.toUpperCase())
            : dash,
      },
      {
        label: "ABA status",
        fact: "councilList",
        render: (c) => (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <AccreditationBadge status={String(c.d.accreditation_status)} />
            {c.d.approval_year ? (
              <span className="t-meta">since {String(c.d.approval_year)}</span>
            ) : null}
          </span>
        ),
      },
      {
        label: "Full-time J.D.",
        fact: "fullTimeCohort",
        render: (c) => yesNo(c.d.offers_full_time),
      },
      { label: "Part-time J.D.", fact: "partTimeList", render: (c) => yesNo(c.d.offers_part_time) },
      {
        label: "Distance-education J.D.",
        fact: "distanceList",
        render: (c) => yesNo(c.d.offers_distance_jd),
      },
    ],
    admissions: [
      {
        label: "Class described",
        fact: "admissions",
        render: (c) => (c.d.stats_year ? `Fall ${c.d.stats_year}` : dash),
      },
      {
        label: "LSAT 25 / 50 / 75",
        fact: "admissions",
        note: "Median in bold; band on a 140–180 scale",
        render: (c) =>
          num(c.d.lsat_50) === null ? (
            dash
          ) : (
            <Percentiles
              p25={num(c.d.lsat_25)}
              p50={num(c.d.lsat_50)!}
              p75={num(c.d.lsat_75)}
              fmt={String}
              scale={{ min: 140, max: 180 }}
            />
          ),
      },
      {
        label: "GPA 25 / 50 / 75",
        fact: "admissions",
        note: "Median in bold; band on a 2.80–4.10 scale",
        render: (c) =>
          num(c.d.gpa_50) === null ? (
            dash
          ) : (
            <Percentiles
              p25={num(c.d.gpa_25)}
              p50={num(c.d.gpa_50)!}
              p75={num(c.d.gpa_75)}
              fmt={(n) => n.toFixed(2)}
              scale={{ min: 2.8, max: 4.1 }}
            />
          ),
      },
      { label: "Acceptance rate", fact: "admissions", render: (c) => pct(c.d.acceptance_rate) },
      {
        label: "Applications",
        fact: "admissions",
        render: (c) => (num(c.d.applications) === null ? dash : fmt.int(num(c.d.applications)!)),
      },
    ],
    enrollment: [
      {
        label: "First-year class",
        fact: "admissions",
        render: (c) =>
          num(c.d.first_year_enrollment) === null ? (
            dash
          ) : (
            <>
              {fmt.int(num(c.d.first_year_enrollment)!)}
              {c.d.stats_year ? (
                <span className="t-meta block">Fall {String(c.d.stats_year)}</span>
              ) : null}
            </>
          ),
      },
      {
        label: "Part-time first-year students",
        fact: "partTimeAdmissions",
        render: (c) =>
          num(c.d.pt_first_year) === null ? (
            dash
          ) : (
            <>
              {fmt.int(num(c.d.pt_first_year)!)}
              {c.d.pt_year ? (
                <span className="t-meta block">Fall {String(c.d.pt_year)}</span>
              ) : null}
            </>
          ),
      },
      {
        label: "Total J.D. enrollment",
        fact: "enrollment",
        render: (c) => {
          const e = (
            enrollRows as { law_school_id: string; total_jd: number | null; report_year: number }[]
          ).find((x) => x.law_school_id === c.d.id);
          if (!e) return dash;
          if (e.total_jd === null) return dash;
          return (
            <>
              {fmt.int(e.total_jd)}
              <span className="t-meta block">{e.report_year} ABA report</span>
            </>
          );
        },
      },
      {
        label: "Transfers in",
        fact: "transfers",
        note: "Students who transferred in, latest ABA 509 report",
        render: (c) => latestCount(transferRows, c.d.id, "transfers_in"),
      },
      {
        label: "Full-time faculty",
        fact: "faculty",
        render: (c) => latestCount(facultyRows, c.d.id, "full_time_faculty"),
      },
    ],
    deadlines: [
      {
        label: `${cycle} deadlines (verified)`,
        render: (c) => {
          const ds = deadlines.filter((d) => d.law_school_id === c.d.id);
          return ds.length ? (
            <ul className="space-y-1.5">
              {ds.map((d) => (
                <li key={`${d.label}${d.deadline_date}`}>
                  {d.label}: {formatDateOnly(d.deadline_date, { short: true })}
                  <Cite
                    source={
                      d.snapshot_id && deadlineSources.get(d.snapshot_id)
                        ? {
                            ...deadlineSources.get(d.snapshot_id)!,
                            verificationStatus: "verified",
                            verifiedAt: d.verified_at,
                          }
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-fg-muted italic">
              {deadlineAbsenceLabel(coverageFor(c.d.id, "applicationDeadline"))}
            </span>
          );
        },
      },
      {
        label: `${cycle} test policy (verified)`,
        fact: "testPolicy",
        note: "From each school's own admissions pages. A test with no verified policy is left out.",
        render: (c) => {
          const line = testPolicyLine(
            (
              testRows as { law_school_id: string; test: string; accepted: boolean | null }[]
            ).filter((t) => t.law_school_id === c.d.id),
          );
          if (line) return line;
          const state = coverageFor(c.d.id, "testPolicy");
          return (
            <span className="text-fg-muted italic">
              {state === "retrieval_blocked" ||
              state === "parse_failed" ||
              state === "verified_not_applicable"
                ? deadlineAbsenceLabel(state)
                : "Not yet verified"}
            </span>
          );
        },
      },
      {
        label: "Application fee (ABA-reported)",
        fact: "aba509Basics",
        render: (c) => {
          if (num(c.d.aba_reported_fee) === null) return dash;
          if (num(c.d.aba_reported_fee) === 0) return "None";
          return fmt.usd(num(c.d.aba_reported_fee)!);
        },
        note: "As reported in the school's latest 509 report (prior cycle).",
      },
    ],
    costs: [
      {
        label: "Tuition year",
        fact: (c) =>
          factSources.get(String(c.d.id))?.get("tuition") ??
          factSources.get(String(c.d.id))?.get("tuitionPerCredit"),
        render: (c) => (c.d.tuition_year ? String(c.d.tuition_year) : dash),
      },
      {
        label: "Resident tuition (FT)",
        fact: "tuition",
        render: (c) => usd(c.d.ft_resident_tuition),
      },
      {
        label: "Nonresident tuition (FT)",
        fact: "tuitionNonresident",
        render: (c) => usd(c.d.ft_nonresident_tuition),
      },
      {
        label: "Per-credit tuition (FT, resident / nonresident)",
        fact: "tuitionPerCredit",
        render: (c) =>
          c.d.ft_resident_per_credit || c.d.ft_nonresident_per_credit ? (
            <>
              {usd(c.d.ft_resident_per_credit)} / {usd(c.d.ft_nonresident_per_credit)}
            </>
          ) : (
            dash
          ),
        note: "Shown when the school reports full-time tuition per credit rather than per year.",
      },
      { label: "Fees (FT resident)", fact: "tuition", render: (c) => usd(c.d.ft_resident_fees) },
      {
        label: "Living off campus (estimate)",
        fact: "livingCost",
        render: (c) => usd(living.find((l) => l.law_school_id === c.d.id)?.amount),
      },
      {
        label: "Students receiving grants",
        fact: "grants",
        render: (c) =>
          num(c.d.receiving_grants_pct) === null ? (
            dash
          ) : (
            <>
              {fmt.pct(num(c.d.receiving_grants_pct)!)}
              {c.d.grants_year ? (
                <span className="t-meta block">{String(c.d.grants_year)} ABA report</span>
              ) : null}
            </>
          ),
      },
      {
        label: "Median grant (FT)",
        fact: "grantsFullTime",
        render: (c) => usd(c.d.ft_grant_median),
      },
      {
        label: "Conditional scholarships kept in full",
        fact: "conditionalScholarships",
        note: "Latest ABA-reported entering class; PreLaw Advisor's arithmetic",
        render: (c) => {
          const r = (
            condRows as { law_school_id: string; received: number | null; reduced: number | null }[]
          ).find((x) => x.law_school_id === c.d.id);
          if (!r) return dash;
          if (r.received === null || r.reduced === null) return dash;
          if (r.received === 0) return "None awarded";
          return `${fmt.pct(((r.received - r.reduced) / r.received) * 100)} of ${r.received}`;
        },
      },
    ],
    outcomes: [
      {
        label: "Graduating class",
        fact: "employment",
        render: (c) => (c.d.employment_class ? String(c.d.employment_class) : dash),
      },
      {
        label: "Graduates",
        fact: "employment",
        render: (c) =>
          num(c.d.total_graduates) === null ? dash : fmt.int(num(c.d.total_graduates)!),
      },
      {
        label: "FT/LT bar-passage-required jobs",
        fact: "employment",
        // The share needs a graduate total; when the report gives only the count, show the count.
        render: (c) => countWithShare(c.d.bar_req_ft_lt, c.d.bar_req_ft_lt_pct) ?? dash,
        note: "Percent is PreLaw Advisor's arithmetic.",
      },
      {
        label: "FT/LT J.D.-advantage jobs",
        fact: "employment",
        render: (c) => (num(c.d.jd_adv_ft_lt) === null ? dash : String(c.d.jd_adv_ft_lt)),
      },
      {
        label: "Public interest (all terms)",
        fact: "employment",
        render: (c) =>
          num(c.d.public_interest_total) === null ? dash : String(c.d.public_interest_total),
      },
      {
        label: "Federal clerkships",
        fact: "employment",
        render: (c) =>
          num(c.d.federal_clerkships) === null ? dash : String(c.d.federal_clerkships),
      },
    ],
    bar: [
      {
        label: "First-time pass rate",
        fact: "bar",
        render: (c) =>
          num(c.d.first_time_pass_pct) === null
            ? dash
            : `${fmt.pct(num(c.d.first_time_pass_pct)!)} (class of ${c.d.bar_class})`,
      },
      {
        label: "Weighted jurisdiction rate",
        fact: "bar",
        render: (c) => pct(c.d.weighted_jurisdiction_pct),
      },
      {
        label: "Ultimate pass rate (2 yrs)",
        fact: "barUltimate",
        render: (c) =>
          num(c.d.ultimate_pass_pct) === null
            ? dash
            : `${fmt.pct(num(c.d.ultimate_pass_pct)!)} (class of ${c.d.ultimate_class})`,
      },
    ],
    programs: [
      {
        label: "Clinics (verified)",
        note: "Counts of programs each verified on the school's own pages; every program's page is cited on the profile's Programs tab",
        render: (c) => kindCount(c.d.id, ["clinic"]) || noneVerified(c.d.id),
      },
      {
        label: "Certificates & concentrations",
        render: (c) => kindCount(c.d.id, ["certificate", "concentration"]) || noneVerified(c.d.id),
      },
      {
        label: "Externships & field placements",
        render: (c) => kindCount(c.d.id, ["externship"]) || noneVerified(c.d.id),
      },
      {
        label: "Joint degrees",
        render: (c) => kindCount(c.d.id, ["joint_degree"]) || noneVerified(c.d.id),
      },
      {
        label: "Areas of law with a verified program",
        note: "From each school's own site; each area links to its evidence on the profile. Counts are not a measure of quality",
        render: (c) => {
          const areas = (
            areaRows as { law_school_id: string; name: string; slug: string }[]
          ).filter((a) => a.law_school_id === c.d.id);
          const unique = [...new Map(areas.map((a) => [a.slug, a])).values()];
          return unique.length ? (
            <ul className="space-y-0.5 text-left font-normal">
              {unique.map((a) => (
                <li key={a.slug}>
                  <Link className="link" href={`/schools/${c.d.slug}?tab=areas`}>
                    {a.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            noneVerified(c.d.id)
          );
        },
      },
    ],
    you: [
      {
        label: "Your LSAT vs published",
        fact: (c) => (c.ctx?.lsat ? factSources.get(String(c.d.id))?.get("admissions") : undefined),
        render: (c) =>
          c.ctx?.lsat ? (
            `${c.ctx.lsat}: ${BAND_SHORT[positionAgainst(c.ctx.lsat, { p25: num(c.d.lsat_25), p50: num(c.d.lsat_50), p75: num(c.d.lsat_75) })]}`
          ) : (
            <span className="text-fg-muted italic">
              {user ? "Add your LSAT on your profile" : "Sign in to compare"}
            </span>
          ),
      },
      {
        label: "Your GPA vs published",
        fact: (c) => (c.ctx?.gpa ? factSources.get(String(c.d.id))?.get("admissions") : undefined),
        render: (c) =>
          c.ctx?.gpa ? (
            `${c.ctx.gpa.toFixed(2)}: ${BAND_SHORT[positionAgainst(c.ctx.gpa, { p25: num(c.d.gpa_25), p50: num(c.d.gpa_50), p75: num(c.d.gpa_75) })]}`
          ) : (
            <span className="text-fg-muted italic">
              {user ? "Add your GPA on your profile" : "Sign in to compare"}
            </span>
          ),
        note: "Descriptive only — published percentiles are not admission predictions.",
      },
    ],
  };
  const baseHref = `/compare?schools=${ordered.map((o) => o.slug).join(",")}`;
  const hideParam = hidden.size ? `&hide=${[...hidden].join(",")}` : "";
  const toggleHref = (k: string) => {
    const next = new Set(hidden);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    return next.size ? `${baseHref}&hide=${[...next].join(",")}` : baseHref;
  };
  const withoutHref = (slug: string) => {
    const rest = ordered.filter((o) => o.slug !== slug).map((o) => o.slug);
    return rest.length ? `/compare?schools=${rest.join(",")}${hideParam}` : "/compare";
  };
  const columns: CompareColumn[] = cols.map((c) => ({
    id: String(c.d.id),
    name: String(c.d.name),
    href: `/schools/${c.d.slug}`,
    place: [c.d.city, stateName(c.d.state ? String(c.d.state) : null)].filter(Boolean).join(", "),
    removeHref: withoutHref(String(c.d.slug)),
  }));
  const tableSections: CompareSection[] = CATEGORIES.filter((cat) => !hidden.has(cat.key)).map(
    (cat) => ({
      key: cat.key,
      label: cat.label,
      lines: sections[cat.key].map((line) => ({
        label: line.label,
        note: line.note,
        cells: cols.map((c, i) => {
          const cell = line.render(c);
          if (cell === dash || cell === undetermined) return cell;
          // Program counts gather many pages; each program cites its own page on the profile.
          if (cat.key === "programs")
            return typeof cell === "number" ? (
              <>
                {cell}
                <Link
                  className="t-meta mt-1 block underline decoration-dotted underline-offset-4"
                  href={`/schools/${c.d.slug}?tab=programs`}
                >
                  Sources on profile
                </Link>
              </>
            ) : (
              cell
            );
          const source = sourceOf(line, c);
          return source ? (
            <>
              {cell}
              <Cite source={source} align={i > 0 && i === cols.length - 1 ? "right" : "left"} />
            </>
          ) : (
            cell
          );
        }),
      })),
    }),
  );

  return (
    <>
      <PageMasthead
        title="Compare schools"
        lead="The latest verified figures for each school, side by side, each from the year shown. The comparison describes the schools. It does not pick a winner."
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Compare schools" }]}
        actions={
          ordered.length < 4 ? (
            <ButtonLink href="/schools" variant="inverse">
              Add a school from the directory
            </ButtonLink>
          ) : null
        }
      />
      <div className="bg-band pb-24">
        <div className="page-x pt-8 sm:pt-10">
          {cols.length >= 2 ? (
            <div className="mb-8">
              <CompareCharts
                schools={cols.map((c) => ({
                  name: String(c.d.name),
                  lsat_25: num(c.d.lsat_25),
                  lsat_50: num(c.d.lsat_50),
                  lsat_75: num(c.d.lsat_75),
                  gpa_25: num(c.d.gpa_25),
                  gpa_50: num(c.d.gpa_50),
                  gpa_75: num(c.d.gpa_75),
                  ft_resident_tuition: num(c.d.ft_resident_tuition),
                  first_time_pass_pct: num(c.d.first_time_pass_pct),
                  acceptance_rate: num(c.d.acceptance_rate),
                }))}
              />
            </div>
          ) : null}

          <nav aria-label="Categories" className="flex flex-wrap items-center gap-2">
            <span className="t-label text-fg-muted mr-2">Sections shown</span>
            {CATEGORIES.map((c) => (
              <Link
                key={c.key}
                href={toggleHref(c.key)}
                data-shown={!hidden.has(c.key)}
                className="border-border-strong text-fg-muted hover:border-fg data-[shown=true]:border-primary/40 data-[shown=true]:bg-primary-soft data-[shown=true]:text-primary-strong inline-flex h-8 items-center rounded-full border px-3.5 text-[0.8125rem] font-semibold"
              >
                <span className="sr-only">{hidden.has(c.key) ? "Show" : "Hide"} </span>
                {c.label}
              </Link>
            ))}
          </nav>

          {cols.length ? <CompareTable columns={columns} sections={tableSections} /> : null}
          {cols.length < ordered.length || ordered.length < slugs.length ? (
            <p className="text-warning mt-3 text-sm">Some requested schools were not found.</p>
          ) : null}
          <p className="t-meta mt-4 max-w-3xl">
            Each figure is the latest verified value from the school&rsquo;s ABA required
            disclosures or its own site, labelled with the year or class it describes. The source
            under each figure opens the document it was read from and the date it was retrieved.
            Columns follow the order you chose and are not a ranking.
          </p>
        </div>
        <CompareTray />
      </div>
    </>
  );
}

/** The year a citation covers: the admissions cycle or report year, else when it was read. */
function citeYear(s: SourceRef): string | null {
  if (s.effectiveCycle) return s.effectiveCycle;
  if (s.effectiveYear) return String(s.effectiveYear);
  const d = new Date(s.retrievedAt);
  return Number.isNaN(d.getTime()) ? null : `read ${d.getFullYear()}`;
}

/** One figure's own citation, kept to a single short line under the value. */
function Cite({
  source,
  align = "left",
}: Readonly<{ source: SourceRef | undefined; align?: "left" | "right" }>) {
  if (!source) return null;
  const year = citeYear(source);
  return (
    <span className="mt-1 block" data-testid="compare-cite">
      <SourceCitation
        source={source}
        label={year ? `Source · ${year}` : "Source"}
        align={align}
        className="-ml-1"
      />
    </span>
  );
}

/** A median with its 25th and 75th percentiles and a small band drawn on a fixed scale. */
function Percentiles({
  p25,
  p50,
  p75,
  fmt: f,
  scale,
}: Readonly<{
  p25: number | null;
  p50: number;
  p75: number | null;
  fmt: (n: number) => string;
  scale: { min: number; max: number };
}>) {
  return (
    <span className="block max-w-[12rem]">
      <span>
        {p25 !== null ? f(p25) : "—"} / <strong className="font-bold">{f(p50)}</strong> /{" "}
        {p75 !== null ? f(p75) : "—"}
      </span>
      <MiniRange p25={p25} p50={p50} p75={p75} scale={scale} />
    </span>
  );
}
