import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";

export const dynamic = "force-dynamic";

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const report = await buildCoverageReport(getDb());
  const missing =
    sp.missing && (COVERAGE_DIMENSIONS as readonly string[]).includes(sp.missing)
      ? (sp.missing as (typeof COVERAGE_DIMENSIONS)[number])
      : null;
  const rows = missing ? report.schools.filter((s) => !s[missing]) : report.schools;
  return (
    <div className="space-y-4">
      <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          Show schools missing
          <select
            name="missing"
            defaultValue={missing ?? ""}
            className="border-border-strong bg-surface h-9 rounded-lg border px-2"
          >
            <option value="">(all schools)</option>
            {COVERAGE_DIMENSIONS.map((d) => (
              <option key={d} value={d}>
                {DIMENSION_LABELS[d]}
              </option>
            ))}
          </select>
        </label>
        <button className="border-border-strong hover:bg-surface-muted h-9 rounded-lg border px-3 font-medium">
          Apply
        </button>
        <span className="text-fg-muted">{rows.length} schools</span>
      </form>
      <div className="border-border bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[60rem] text-xs">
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
                  {DIMENSION_LABELS[d].split(" (")[0]!.replace("Current-cycle ", "")}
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
                {COVERAGE_DIMENSIONS.map((d) => (
                  <td key={d} className="px-2 py-1.5 text-center">
                    {s[d] ? (
                      <span className="text-success" aria-label="present">
                        ✓
                      </span>
                    ) : (
                      <span className="text-danger" aria-label="missing">
                        ✗
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
