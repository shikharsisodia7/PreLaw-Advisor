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
import { AdminHeader, FilterBar, FilterField } from "@/components/admin/admin-ui";
import { Select } from "@/components/ui/form";
import { WorkspaceSection } from "@/components/workspace/page-header";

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

function stateClass(st: DimensionState): string {
  if (st === "verified_present") return "text-success";
  return isResolved(st) ? "text-fg-muted" : "text-danger font-semibold";
}

function cellTitle(st: DimensionState, reason: string | undefined): string {
  const suffix = reason ? `: ${reason}` : "";
  return `${label(st)}${suffix}`;
}

export default async function HealthPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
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
  const dimSuffix = dim ? ` · ${DIMENSION_LABELS[dim]}` : "";
  return (
    <div className="space-y-10">
      <AdminHeader
        section="Data health"
        title="Coverage"
        description="Per-school coverage by dataset. Value coverage counts schools with a verified value; resolved coverage also counts schools where the absence of a value is verified and explained."
      />
      <WorkspaceSection
        id="cov"
        title="Coverage by dimension"
        description="The target is no unresolved schools, not a value in every field. Choose a dimension to list the schools that still need it."
        action={
          <Link href="/admin/health/unresolved" className="link text-sm">
            Why each unresolved record is missing
          </Link>
        }
      >
        <div className="border-border relative overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Coverage by dimension</caption>
            <thead className="bg-surface-muted text-left">
              <tr className="border-border border-b">
                <th scope="col" className="px-3 py-2.5 text-[0.8125rem] font-bold">
                  Dimension
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-[0.8125rem] font-bold">
                  Value
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-[0.8125rem] font-bold">
                  Resolved
                </th>
                <th scope="col" className="px-3 py-2.5 text-[0.8125rem] font-bold">
                  States
                </th>
              </tr>
            </thead>
            {Object.entries(COVERAGE_GROUPS).map(([key, g]) => (
              <tbody key={key}>
                <tr className="bg-band">
                  <th
                    scope="colgroup"
                    colSpan={4}
                    className="t-eyebrow text-fg-muted px-3 pt-3 pb-2 text-left text-[0.6875rem]"
                  >
                    {g.label}
                  </th>
                </tr>
                {g.dimensions.map((d) => (
                  <tr key={d} className="border-border hover:bg-surface-muted border-b align-top">
                    <th scope="row" className="px-3 py-2 text-left font-normal">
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
                    <td className="text-fg-muted px-3 py-2 text-xs">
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
      </WorkspaceSection>

      <WorkspaceSection
        id="schools"
        title="Per school"
        description={`${rows.length} schools${dimSuffix}`}
      >
        <div className="space-y-4">
          <FilterBar submitLabel="Apply" reset="/admin/health">
            <FilterField label="Dimension">
              <Select name="missing" defaultValue={dim ?? ""} className="h-9 w-72 max-w-full">
                <option value="">(all schools)</option>
                {COVERAGE_DIMENSIONS.map((d) => (
                  <option key={d} value={d}>
                    {DIMENSION_LABELS[d]}
                  </option>
                ))}
              </Select>
            </FilterField>
            <FilterField label="Show schools that are">
              <Select name="mode" defaultValue={mode} className="h-9 w-64 max-w-full">
                <option value="unresolved">unresolved</option>
                <option value="value">without a verified value</option>
              </Select>
            </FilterField>
          </FilterBar>
          <p className="text-fg-muted text-xs">
            {(Object.keys(MARK) as DimensionState[])
              .map((k) => `${MARK[k]} ${label(k)}`)
              .join(" · ")}
          </p>
          <div className="border-border relative overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[72rem] text-xs">
              <caption className="sr-only">Per-school data coverage</caption>
              <thead className="bg-surface-muted text-fg text-left">
                <tr className="border-border border-b">
                  <th scope="col" className="px-3 py-2 font-bold">
                    School
                  </th>
                  {COVERAGE_DIMENSIONS.map((d) => (
                    <th
                      key={d}
                      scope="col"
                      className="px-2 py-2 text-center font-semibold"
                      title={DIMENSION_LABELS[d]}
                    >
                      {short(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {rows.map((s) => (
                  <tr key={s.slug} className="hover:bg-surface-muted">
                    <th scope="row" className="px-3 py-1.5 text-left font-normal">
                      <Link
                        href={`/admin/health/${s.slug}`}
                        className="hover:text-primary font-semibold hover:underline"
                      >
                        {s.name}
                      </Link>
                    </th>
                    {COVERAGE_DIMENSIONS.map((d) => {
                      const st = s.states[d];
                      return (
                        <td
                          key={d}
                          className="px-2 py-1.5 text-center"
                          title={cellTitle(st, s.reasons[d])}
                        >
                          <span className={stateClass(st)}>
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
        </div>
      </WorkspaceSection>
    </div>
  );
}
