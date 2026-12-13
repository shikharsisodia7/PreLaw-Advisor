import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/session";
import { getDb } from "@/lib/db/client";
import {
  buildCoverageReport,
  COVERAGE_DIMENSIONS,
  DIMENSION_LABELS,
  type CoverageDimension,
  type DimensionState,
  type UnresolvedCoverage,
} from "@/ingest/coverage";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { safeExternalUrl } from "@/components/data/source";
import { AdminHeader, FilterBar, FilterField, ResultCount } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Unresolved data" };
export const dynamic = "force-dynamic";

const PATH = "/admin/unresolved";

const stateLabel = (s: DimensionState) =>
  s === "unresolved" ? "Nothing recorded" : COVERAGE_STATE_LABELS[s];

function query(params: Record<string, string | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${PATH}?${s}` : PATH;
}

function Source({ u }: Readonly<{ u: UnresolvedCoverage }>) {
  const href = safeExternalUrl(u.sourceUrl);
  if (!href && !u.snapshotId) return <span className="text-fg-muted">No source recorded</span>;
  return (
    <span className="flex flex-col gap-0.5">
      {href ? (
        <a
          className="link inline-flex min-h-6 items-center break-all"
          href={href}
          rel="noopener noreferrer"
          target="_blank"
        >
          {href}
        </a>
      ) : null}
      {u.snapshotId ? (
        <Link
          className="link inline-flex min-h-6 items-center text-xs"
          href={`/admin/sources/${u.snapshotId}`}
        >
          Stored snapshot
        </Link>
      ) : null}
    </span>
  );
}

function Determined({ u }: Readonly<{ u: UnresolvedCoverage }>) {
  if (u.basis === "derived")
    return <span className="text-fg-muted">Computed from published data on each load</span>;
  return (
    <span className="flex flex-col gap-0.5">
      <span className="num whitespace-nowrap">{u.determinedAt?.slice(0, 10)}</span>
      <span className="text-fg-muted text-xs break-words">{u.determinedBy}</span>
      {u.runId ? (
        <Link
          className="link inline-flex min-h-6 items-center text-xs"
          href={`/admin/runs?run=${u.runId}`}
        >
          run {u.runId.slice(0, 8)}
        </Link>
      ) : null}
    </span>
  );
}

/**
 * Every school and data category that is neither present nor explained, with exactly why: the
 * stored coverage state (school_coverage_states) with its reason, source URL, snapshot, run and
 * the date it was determined, or, where nothing is stored, the reason computed from the data.
 */
export default async function UnresolvedPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  await requireAdminPage(PATH);
  const sp = await searchParams;
  const report = await buildCoverageReport(getDb());
  const dimension = (COVERAGE_DIMENSIONS as readonly string[]).includes(sp.dimension ?? "")
    ? (sp.dimension as CoverageDimension)
    : null;
  const statesPresent = [...new Set(report.unresolved.map((u) => u.state))].sort((a, b) =>
    a.localeCompare(b),
  );
  const state = statesPresent.includes(sp.state as DimensionState)
    ? (sp.state as DimensionState)
    : null;
  const rows = report.unresolved.filter(
    (u) => (!dimension || u.dimension === dimension) && (!state || u.state === state),
  );

  const byDimension = COVERAGE_DIMENSIONS.map((d) => {
    const items = report.unresolved.filter((u) => u.dimension === d);
    const counts = new Map<DimensionState, number>();
    for (const u of items) counts.set(u.state, (counts.get(u.state) ?? 0) + 1);
    return { d, total: items.length, counts };
  }).filter((x) => x.total > 0);

  return (
    <div className="space-y-10">
      <AdminHeader
        section="Data health"
        title="Unresolved data"
        description="Each school and data category with neither a verified value nor a verified explanation, and exactly why. A blocked or unreadable page is not evidence that the information does not exist."
        back={{ href: "/admin/health", label: "Coverage" }}
        actions={
          <a className="link text-sm" href="/api/admin/coverage?format=csv">
            CSV export
          </a>
        }
      />

      <WorkspaceSection
        id="by-category"
        title="By data category"
        description={`${report.unresolved.length} unresolved school and category pairs across ${report.schoolCount} schools, cycle ${report.cycle}.`}
      >
        {byDimension.length ? (
          <DataTable caption="Unresolved pairs by data category and state" captionHidden>
            <thead>
              <tr>
                <Th>Data category</Th>
                <Th className="text-right">Unresolved</Th>
                <Th>Why</Th>
              </tr>
            </thead>
            <tbody>
              {byDimension.map(({ d, total, counts }) => (
                <tr key={d} className="hover:bg-surface-muted align-top">
                  <Td>
                    <Link className="link" href={query({ dimension: d })}>
                      {DIMENSION_LABELS[d]}
                    </Link>
                  </Td>
                  <TdNum className="font-semibold">{total}</TdNum>
                  <Td>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {[...counts].map(([st, n]) => (
                        <li key={st}>
                          <Link className="link" href={query({ dimension: d, state: st })}>
                            {stateLabel(st)}
                          </Link>{" "}
                          <span className="num text-fg-muted">{n}</span>
                        </li>
                      ))}
                    </ul>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="Nothing unresolved">
            Every school has a verified value or a verified explanation in every category.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="records" title="Records">
        <div className="space-y-4">
          <FilterBar reset={PATH}>
            <FilterField label="Data category">
              <Select
                name="dimension"
                defaultValue={dimension ?? ""}
                className="h-9 w-72 max-w-full"
              >
                <option value="">All categories</option>
                {COVERAGE_DIMENSIONS.map((d) => (
                  <option key={d} value={d}>
                    {DIMENSION_LABELS[d]}
                  </option>
                ))}
              </Select>
            </FilterField>
            <FilterField label="State">
              <Select name="state" defaultValue={state ?? ""} className="h-9 w-64 max-w-full">
                <option value="">All states</option>
                {statesPresent.map((st) => (
                  <option key={st} value={st}>
                    {stateLabel(st)}
                  </option>
                ))}
              </Select>
            </FilterField>
          </FilterBar>
          <ResultCount>
            {rows.length} record{rows.length === 1 ? "" : "s"}
            {dimension ? ` · ${DIMENSION_LABELS[dimension]}` : ""}
            {state ? ` · ${stateLabel(state)}` : ""}
          </ResultCount>
          {rows.length ? (
            <DataTable
              caption="Unresolved records with their reason, source and date"
              captionHidden
            >
              <thead>
                <tr>
                  <Th>School</Th>
                  <Th>Data category</Th>
                  <Th>State</Th>
                  <Th>Why it is missing</Th>
                  <Th>Source</Th>
                  <Th>Determined</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={`${u.slug}|${u.dimension}`} className="hover:bg-surface-muted align-top">
                    <Td>
                      <Link className="link font-semibold" href={`/admin/health/${u.slug}`}>
                        {u.name}
                      </Link>
                    </Td>
                    <Td>{DIMENSION_LABELS[u.dimension]}</Td>
                    <Td>
                      <Badge tone={u.state === "unresolved" ? "danger" : "warning"}>
                        {stateLabel(u.state)}
                      </Badge>
                    </Td>
                    <Td className="max-w-[28rem]">{u.reason || "No reason recorded."}</Td>
                    <Td className="max-w-[18rem]">
                      <Source u={u} />
                    </Td>
                    <Td>
                      <Determined u={u} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : (
            <EmptyState title="No records match">Clear the filters to see every record.</EmptyState>
          )}
        </div>
      </WorkspaceSection>
    </div>
  );
}
