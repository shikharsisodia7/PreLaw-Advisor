import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import {
  buildCoverageReport,
  COVERAGE_DIMENSIONS,
  COVERAGE_GROUPS,
  DIMENSION_LABELS,
  type CoverageDimension,
  type DimensionState,
} from "@/ingest/coverage";
import { COVERAGE_STATE_LABELS, isResolved } from "@/ingest/coverage-states";

export const dynamic = "force-dynamic";

const MARK: Record<DimensionState, string> = {
  verified_present: "✓",
  verified_not_published: "NP",
  verified_not_applicable: "NA",
  verified_rolling_no_fixed_deadline: "R",
  verified_source_unavailable: "NS",
  retrieval_blocked: "B",
  pending_review: "P",
  parse_failed: "F",
  stale: "S",
  unresolved: "—",
};

const label = (s: DimensionState) => (s === "unresolved" ? "Unresolved" : COVERAGE_STATE_LABELS[s]);
const short = (d: CoverageDimension) =>
  DIMENSION_LABELS[d].split(" (")[0]!.replace("Current-cycle ", "").replace("Current ", "");

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/health");
  const sp = await searchParams;
  const report = await buildCoverageReport(getDb());
  const dim =
    sp.missing && (COVERAGE_DIMENSIONS as readonly string[]).includes(sp.missing)
      ? (sp.missing as CoverageDimension)
      : null;
  const mode = sp.mode === "value" ? "value" : "unresolved";
  const rows = dim
    ? report.schools.filter((s) => (mode === "value" ? !s[dim] : !isResolved(s.states[dim])))
    : report.schools;
  return (
    <div className="space-y-8">
      <section aria-labelledby="cov-h">
        <h2 id="cov-h" className="t-h3 border-rule border-b pb-2">
          Coverage by dimension
        </h2>
        <p className="text-fg-muted mt-3 max-w-3xl text-sm">
          Value coverage counts schools with a verified value. Resolved coverage also counts schools
          where the absence of a value is verified and explained. The target is no unresolved
          schools, not a value in every field.
        </p>
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Coverage by dimension</caption>
            <thead className="text-left">
              <tr className="border-border-strong border-b">
                <th scope="col" className="t-eyebrow text-fg-muted py-2 pr-3 font-semibold">
                  Dimension
                </th>
                <th
                  scope="col"
                  className="t-eyebrow text-fg-muted px-3 py-2 text-right font-semibold"
                >
                  Value
                </th>
                <th
                  scope="col"
                  className="t-eyebrow text-fg-muted px-3 py-2 text-right font-semibold"
                >
                  Resolved
                </th>
                <th scope="col" className="t-eyebrow text-fg-muted py-2 pl-3 font-semibold">
                  States
                </th>
              </tr>
            </thead>
            {Object.entries(COVERAGE_GROUPS).map(([key, g]) => (
              <tbody key={key}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={4}
                    className="pt-5 pb-1 text-left font-serif text-base"
                  >
                    {g.label}
                  </th>
                </tr>
                {g.dimensions.map((d) => (
                  <tr key={d} className="border-border border-b align-top">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <Link href={`/admin/health?missing=${d}`} className="link">
                        {DIMENSION_LABELS[d]}
                      </Link>
                    </th>
                    <td className="num px-3 py-2 text-right">
                      {report.percentages[d].toFixed(1)}%
                    </td>
                    <td className="num px-3 py-2 text-right font-semibold">
                      {report.resolved[d].toFixed(1)}%
                    </td>
                    <td className="text-fg-muted py-2 pl-3 text-xs">
                      {Object.entries(report.stateCounts[d])
                        .sort((a, b) => b[1] - a[1])
                        .map(([s, c]) => `${label(s as DimensionState)} ${c}`)
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <section aria-labelledby="schools-h" className="space-y-4">
        <h2 id="schools-h" className="t-h3 border-rule border-b pb-2">
          Per school
        </h2>
        <form
          method="get"
          className="flex flex-wrap items-end gap-3 text-sm [&_label]:max-w-full [&_select]:max-w-full"
        >
          <label className="flex flex-col gap-1">
            Dimension
            <select
              name="missing"
              defaultValue={dim ?? ""}
              className="border-border-strong bg-surface h-9 border px-2"
            >
              <option value="">(all schools)</option>
              {COVERAGE_DIMENSIONS.map((d) => (
                <option key={d} value={d}>
                  {DIMENSION_LABELS[d]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Show schools that are
            <select
              name="mode"
              defaultValue={mode}
              className="border-border-strong bg-surface h-9 border px-2"
            >
              <option value="unresolved">unresolved</option>
              <option value="value">without a verified value</option>
            </select>
          </label>
          <button className="border-fg hover:bg-fg hover:text-bg h-9 border px-3 font-semibold">
            Apply
          </button>
          <span className="text-fg-muted">{rows.length} schools</span>
        </form>
        <p className="text-fg-muted text-xs">
          {(Object.keys(MARK) as DimensionState[]).map((k) => `${MARK[k]} ${label(k)}`).join(" · ")}
        </p>
        <div className="border-border relative overflow-x-auto border">
          <table className="w-full min-w-[72rem] text-xs">
            <caption className="sr-only">Per-school data coverage</caption>
            <thead className="bg-surface-muted text-fg-muted text-left">
              <tr>
                <th scope="col" className="px-3 py-2">
                  School
                </th>
                {COVERAGE_DIMENSIONS.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className="px-2 py-2 text-center"
                    title={DIMENSION_LABELS[d]}
                  >
                    {short(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {rows.map((s) => (
                <tr key={s.slug}>
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">
                    <Link href={`/admin/health/${s.slug}`} className="hover:underline">
                      {s.name}
                    </Link>
                  </th>
                  {COVERAGE_DIMENSIONS.map((d) => {
                    const st = s.states[d];
                    return (
                      <td
                        key={d}
                        className="px-2 py-1.5 text-center"
                        title={`${label(st)}${s.reasons[d] ? `: ${s.reasons[d]}` : ""}`}
                      >
                        <span
                          className={
                            st === "verified_present"
                              ? "text-success"
                              : isResolved(st)
                                ? "text-fg-muted"
                                : "text-danger font-semibold"
                          }
                        >
                          {MARK[st]}
                          <span className="sr-only"> {label(st)}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
