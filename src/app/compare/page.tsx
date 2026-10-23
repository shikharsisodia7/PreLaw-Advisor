import type { Metadata } from "next";
import Link from "next/link";
import { inArray, sql } from "drizzle-orm";
import { lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { BAND_SHORT, positionAgainst } from "@/lib/positioning";
import { getSessionUser } from "@/lib/session";
import { userContextForSchool } from "@/server/school";
import { accreditationText } from "@/components/schools/accreditation-badge";
import { CompareTray } from "@/components/schools/compare-store";
import { fmt } from "@/components/data/value";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink } from "@/components/ui/button";
import { PageMasthead } from "@/components/editorial/layout";
import { CompareCharts } from "@/components/data/compare-charts";

export const metadata: Metadata = {
  title: "Compare schools",
  description: "Compare up to four law schools side by side using official, source-cited data.",
};
export const dynamic = "force-dynamic";

type Row = Record<string, string | number | boolean | null>;

const CATEGORIES = [
  { key: "basics", label: "Location & program" },
  { key: "admissions", label: "Admissions statistics" },
  { key: "deadlines", label: "Deadlines & fees" },
  { key: "costs", label: "Costs & aid" },
  { key: "outcomes", label: "Employment" },
  { key: "bar", label: "Bar passage" },
  { key: "programs", label: "Programs & areas of law" },
  { key: "you", label: "Your positioning" },
] as const;

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
          tone="fog"
          eyebrow="Plan"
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
  const schools = await db
    .select({ id: lawSchools.id, slug: lawSchools.slug })
    .from(lawSchools)
    .where(inArray(lawSchools.slug, slugs));
  const ordered = slugs
    .map((s) => schools.find((x) => x.slug === s))
    .filter((x): x is { id: string; slug: string } => !!x);
  const dir = ordered.length
    ? (
        await db.execute<Row>(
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
        await db.execute<{ law_school_id: string; label: string; deadline_date: string }>(sql`
          select d.law_school_id, d.label, d.deadline_date::text from application_deadlines d join admissions_cycles c on c.id = d.cycle_id
          where c.label = ${cycle} and d.verification_status = 'verified' and d.law_school_id in (${sql.join(
            ordered.map((o) => sql`${o.id}::uuid`),
            sql`, `,
          )}) order by d.deadline_date`)
      ).rows
    : [];
  const living = ordered.length
    ? (
        await db.execute<{ law_school_id: string; amount: string }>(sql`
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
  const [programCounts, areaRows, condRows] = ordered.length
    ? await Promise.all([
        db.execute<{ law_school_id: string; kind: string; n: number }>(sql`
          select law_school_id, kind, count(*)::int as n from programs
          where verification_status = 'verified' and status = 'active' and law_school_id in (${idList})
          group by 1, 2`),
        db.execute<{ law_school_id: string; name: string; slug: string }>(sql`
          select distinct e.law_school_id, coalesce(pa.name, a.name) as name, coalesce(pa.slug, a.slug) as slug
          from school_practice_area_evidence e
          join practice_areas a on a.id = e.practice_area_id
          left join practice_areas pa on pa.id = a.parent_id
          where e.law_school_id in (${idList})
          order by 2`),
        db.execute<{ law_school_id: string; received: number | null; reduced: number | null }>(sql`
          select distinct on (law_school_id) law_school_id, students_receiving as received,
            reduced_or_eliminated as reduced
          from conditional_scholarship_statistics
          where verification_status = 'verified' and law_school_id in (${idList})
          order by law_school_id, report_year desc, academic_year desc`),
      ]).then((r) => r.map((x) => x.rows))
    : [[], [], []];
  const kindCount = (id: unknown, kinds: string[]) =>
    (programCounts as { law_school_id: string; kind: string; n: number }[])
      .filter((p) => p.law_school_id === id && kinds.includes(p.kind))
      .reduce((a, b) => a + b.n, 0);
  const user = await getSessionUser();
  const ctxs = user
    ? await Promise.all(ordered.map((o) => userContextForSchool(user.id, o.id)))
    : null;
  const cols = ordered
    .map((o, i) => ({ d: dir.find((r) => r.id === o.id)!, ctx: ctxs?.[i] ?? null }))
    .filter((c) => c.d);

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const dash = <span className="text-fg-muted italic">Not published</span>;
  // Zero verified programs is not evidence that a school has none: the crawl may be incomplete.
  const noneVerified = <span className="text-fg-muted italic">None verified yet</span>;
  const pct = (v: unknown) => (num(v) === null ? dash : fmt.pct(num(v)!));
  const usd = (v: unknown) => (num(v) === null ? dash : fmt.usd(num(v)!));

  type Line = {
    label: string;
    render: (c: (typeof cols)[number]) => React.ReactNode;
    note?: string;
  };
  const sections: Record<(typeof CATEGORIES)[number]["key"], Line[]> = {
    basics: [
      {
        label: "Location",
        render: (c) => [c.d.city, c.d.state].filter(Boolean).join(", ") || dash,
      },
      {
        label: "Institution type",
        render: (c) =>
          c.d.institution_type
            ? String(c.d.institution_type).replace(/^\w/, (m) => m.toUpperCase())
            : dash,
      },
      { label: "ABA status", render: (c) => accreditationText(String(c.d.accreditation_status)) },
      { label: "Part-time J.D.", render: (c) => (c.d.offers_part_time ? "Yes" : "No") },
      { label: "Distance-education J.D.", render: (c) => (c.d.offers_distance_jd ? "Yes" : "No") },
    ],
    admissions: [
      {
        label: "Class described",
        render: (c) => (c.d.stats_year ? `Fall ${c.d.stats_year}` : dash),
      },
      {
        label: "LSAT 25 / 50 / 75",
        render: (c) =>
          num(c.d.lsat_50) === null ? dash : `${c.d.lsat_25} / ${c.d.lsat_50} / ${c.d.lsat_75}`,
      },
      {
        label: "GPA 25 / 50 / 75",
        render: (c) =>
          num(c.d.gpa_50) === null
            ? dash
            : `${num(c.d.gpa_25)?.toFixed(2)} / ${num(c.d.gpa_50)?.toFixed(2)} / ${num(c.d.gpa_75)?.toFixed(2)}`,
      },
      { label: "Acceptance rate", render: (c) => pct(c.d.acceptance_rate) },
      {
        label: "Applications",
        render: (c) => (num(c.d.applications) === null ? dash : fmt.int(num(c.d.applications)!)),
      },
      {
        label: "First-year class",
        render: (c) =>
          num(c.d.first_year_enrollment) === null ? dash : fmt.int(num(c.d.first_year_enrollment)!),
      },
    ],
    deadlines: [
      {
        label: `${cycle} deadlines (verified)`,
        render: (c) => {
          const ds = deadlines.filter((d) => d.law_school_id === c.d.id);
          return ds.length ? (
            ds
              .map((d) => `${d.label}: ${formatDateOnly(d.deadline_date, { short: true })}`)
              .join("; ")
          ) : (
            <span className="text-fg-muted italic">Not yet verified</span>
          );
        },
      },
      {
        label: "Application fee (ABA-reported)",
        render: (c) =>
          num(c.d.aba_reported_fee) === null
            ? dash
            : num(c.d.aba_reported_fee) === 0
              ? "None"
              : fmt.usd(num(c.d.aba_reported_fee)!),
        note: "As reported in the school's latest 509 report (prior cycle).",
      },
    ],
    costs: [
      {
        label: "Tuition year",
        render: (c) => (c.d.tuition_year ? String(c.d.tuition_year) : dash),
      },
      { label: "Resident tuition (FT)", render: (c) => usd(c.d.ft_resident_tuition) },
      { label: "Nonresident tuition (FT)", render: (c) => usd(c.d.ft_nonresident_tuition) },
      {
        label: "Per-credit tuition (FT, resident / nonresident)",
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
      { label: "Fees (FT resident)", render: (c) => usd(c.d.ft_resident_fees) },
      {
        label: "Living off campus (estimate)",
        render: (c) => usd(living.find((l) => l.law_school_id === c.d.id)?.amount),
      },
      { label: "Students receiving grants", render: (c) => pct(c.d.receiving_grants_pct) },
      { label: "Median grant (FT)", render: (c) => usd(c.d.ft_grant_median) },
      {
        label: "Conditional scholarships kept in full",
        note: "Latest ABA-reported entering class; PreLaw Advisor's arithmetic",
        render: (c) => {
          const r = (
            condRows as { law_school_id: string; received: number | null; reduced: number | null }[]
          ).find((x) => x.law_school_id === c.d.id);
          if (!r || r.received === null || r.reduced === null) return dash;
          if (r.received === 0) return "None awarded";
          return `${fmt.pct(((r.received - r.reduced) / r.received) * 100)} of ${r.received}`;
        },
      },
    ],
    outcomes: [
      {
        label: "Graduating class",
        render: (c) => (c.d.employment_class ? String(c.d.employment_class) : dash),
      },
      {
        label: "Graduates",
        render: (c) =>
          num(c.d.total_graduates) === null ? dash : fmt.int(num(c.d.total_graduates)!),
      },
      {
        label: "FT/LT bar-passage-required jobs",
        render: (c) =>
          num(c.d.bar_req_ft_lt) === null
            ? dash
            : `${c.d.bar_req_ft_lt} (${fmt.pct(num(c.d.bar_req_ft_lt_pct)!)})`,
        note: "Percent is PreLaw Advisor's arithmetic.",
      },
      {
        label: "FT/LT J.D.-advantage jobs",
        render: (c) => (num(c.d.jd_adv_ft_lt) === null ? dash : String(c.d.jd_adv_ft_lt)),
      },
      {
        label: "Public interest (all terms)",
        render: (c) =>
          num(c.d.public_interest_total) === null ? dash : String(c.d.public_interest_total),
      },
      {
        label: "Federal clerkships",
        render: (c) =>
          num(c.d.federal_clerkships) === null ? dash : String(c.d.federal_clerkships),
      },
    ],
    bar: [
      {
        label: "First-time pass rate",
        render: (c) =>
          num(c.d.first_time_pass_pct) === null
            ? dash
            : `${fmt.pct(num(c.d.first_time_pass_pct)!)} (class of ${c.d.bar_class})`,
      },
      { label: "Weighted jurisdiction rate", render: (c) => pct(c.d.weighted_jurisdiction_pct) },
      {
        label: "Ultimate pass rate (2 yrs)",
        render: (c) =>
          num(c.d.ultimate_pass_pct) === null
            ? dash
            : `${fmt.pct(num(c.d.ultimate_pass_pct)!)} (class of ${c.d.ultimate_class})`,
      },
    ],
    programs: [
      { label: "Clinics (verified)", render: (c) => kindCount(c.d.id, ["clinic"]) || noneVerified },
      {
        label: "Certificates & concentrations",
        render: (c) => kindCount(c.d.id, ["certificate", "concentration"]) || noneVerified,
      },
      {
        label: "Externships & field placements",
        render: (c) => kindCount(c.d.id, ["externship"]) || noneVerified,
      },
      {
        label: "Joint degrees",
        render: (c) => kindCount(c.d.id, ["joint_degree"]) || noneVerified,
      },
      {
        label: "Areas of law with a verified program",
        note: "From each school's own site; counts are not a measure of quality",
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
            noneVerified
          );
        },
      },
    ],
    you: [
      {
        label: "Your LSAT vs published",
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
  const toggleHref = (k: string) => {
    const next = new Set(hidden);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    return next.size ? `${baseHref}&hide=${[...next].join(",")}` : baseHref;
  };

  return (
    <>
      <PageMasthead
        tone="fog"
        eyebrow="Plan"
        title="Compare schools"
        lead="The latest verified figures for each school, side by side, each from the year shown. The comparison describes the schools. It does not pick a winner."
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Compare schools" }]}
      />
      <div className="page-x py-10 sm:py-14">
        {cols.length >= 2 ? (
          <div className="mb-10">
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
        <nav aria-label="Categories" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="t-eyebrow text-fg-muted">Sections</span>
          {CATEGORIES.map((c) => (
            <Link
              key={c.key}
              href={toggleHref(c.key)}
              data-shown={!hidden.has(c.key)}
              className="text-fg-muted data-[shown=true]:text-fg data-[shown=true]:border-primary hover:text-fg border-b border-transparent pb-1 text-sm font-medium"
            >
              <span className="sr-only">{hidden.has(c.key) ? "Show" : "Hide"} </span>
              {c.label}
            </Link>
          ))}
        </nav>

        <div className="border-rule relative mt-8 hidden overflow-x-auto border-t md:block">
          <table className="w-full table-fixed text-[0.9375rem]">
            <caption className="sr-only">Side-by-side comparison of {cols.length} schools</caption>
            <thead>
              <tr className="border-border border-b">
                <th scope="col" className="t-eyebrow text-fg-muted w-56 py-4 pr-4 text-left">
                  Measure
                </th>
                {cols.map((c) => (
                  <th key={String(c.d.id)} scope="col" className="px-4 py-4 text-left align-bottom">
                    <Link
                      href={`/schools/${c.d.slug}`}
                      className="hover:text-primary font-serif text-lg leading-snug font-normal underline-offset-4 hover:underline"
                    >
                      {String(c.d.name)}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            {CATEGORIES.filter((cat) => !hidden.has(cat.key)).map((cat) => (
              <tbody key={cat.key}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={cols.length + 1}
                    className="border-rule border-b pt-10 pb-3 text-left font-serif text-xl font-normal"
                  >
                    {cat.label}
                  </th>
                </tr>
                {sections[cat.key].map((line) => (
                  <tr key={line.label} className="border-border border-b">
                    <th
                      scope="row"
                      className="text-fg-muted py-3 pr-4 text-left align-top text-sm font-normal"
                    >
                      {line.label}
                      {line.note ? <span className="mt-1 block text-xs">{line.note}</span> : null}
                    </th>
                    {cols.map((c) => (
                      <td key={String(c.d.id)} className="num px-4 py-3 align-top">
                        {line.render(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>

        <div className="mt-8 space-y-12 md:hidden">
          {cols.map((c) => (
            <section
              key={String(c.d.id)}
              className="border-rule border-t pt-5"
              aria-label={String(c.d.name)}
            >
              <Link
                href={`/schools/${c.d.slug}`}
                className="hover:text-primary font-serif text-2xl leading-tight"
              >
                {String(c.d.name)}
              </Link>
              {CATEGORIES.filter((cat) => !hidden.has(cat.key)).map((cat) => (
                <div key={cat.key} className="mt-6">
                  <h2 className="t-eyebrow text-fg-muted">{cat.label}</h2>
                  <dl className="divide-border border-border mt-2 divide-y border-t text-sm">
                    {sections[cat.key].map((line) => (
                      <div key={line.label} className="flex justify-between gap-4 py-2.5">
                        <dt className="text-fg-muted">{line.label}</dt>
                        <dd className="num text-right">{line.render(c)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </section>
          ))}
        </div>
        {cols.length < ordered.length || ordered.length < slugs.length ? (
          <p className="text-warning mt-3 text-sm">Some requested schools were not found.</p>
        ) : null}
        <CompareTray />
      </div>
    </>
  );
}
