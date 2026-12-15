import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { ingestionErrors, ingestionRuns, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/status";
import { AdminHeader } from "@/components/admin/admin-ui";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const dynamic = "force-dynamic";

function runStatusTone(status: string): "success" | "warning" | "info" | "danger" {
  if (status === "succeeded") return "success";
  if (status === "partial") return "warning";
  if (status === "running") return "info";
  return "danger";
}

export default async function RunsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage("/admin/runs");
  const sp = await searchParams;
  const db = getDb();
  const runs = await db
    .select()
    .from(ingestionRuns)
    .orderBy(desc(ingestionRuns.startedAt))
    .limit(50);
  const selected = runs.find((r) => r.id === sp.run) ?? runs[0];
  const errors = selected
    ? await db
        .select({ e: ingestionErrors, school: lawSchools.name })
        .from(ingestionErrors)
        .leftJoin(lawSchools, eq(lawSchools.id, ingestionErrors.lawSchoolId))
        .where(eq(ingestionErrors.runId, selected.id))
        .orderBy(desc(ingestionErrors.createdAt))
        .limit(200)
    : [];
  return (
    <div>
      <AdminHeader
        section="Pipeline"
        title="Ingestion runs"
        description="The 50 most recent runs with their counts, parameters and errors. Choose a run to see its details."
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <nav aria-label="Runs">
          <ul className="border-border divide-border relative max-h-[75vh] divide-y overflow-y-auto rounded-lg border text-sm">
            {runs.map((r) => (
              <li key={r.id}>
                <a
                  href={`/admin/runs?run=${r.id}`}
                  aria-current={r.id === selected?.id ? "page" : undefined}
                  className="ws-link hover:bg-surface-muted block px-3 py-2.5"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {r.job}
                      {r.dryRun ? (
                        <span className="text-fg-muted font-normal"> (dry run)</span>
                      ) : (
                        ""
                      )}
                    </span>
                    <Badge tone={runStatusTone(r.status)}>{humanize(r.status)}</Badge>
                  </span>
                  <span className="text-fg-muted block text-xs font-normal">
                    {new Date(r.startedAt).toLocaleString("en-US")} · {r.errorCount} errors
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {selected ? (
          <div className="min-w-0 space-y-6">
            <section aria-labelledby="run-h" className="border-border rounded-lg border">
              <div className="border-border flex flex-wrap items-start justify-between gap-3 border-b px-5 py-3.5">
                <div className="min-w-0">
                  <h2 id="run-h" className="text-[1.0625rem] font-bold">
                    {selected.job} run
                  </h2>
                  <p className="t-meta mt-0.5">
                    Started {new Date(selected.startedAt).toLocaleString("en-US")}
                    {selected.finishedAt
                      ? ` · finished ${new Date(selected.finishedAt).toLocaleString("en-US")}`
                      : " · still running"}{" "}
                    · triggered by {selected.triggeredBy}
                  </p>
                </div>
                <Badge tone={runStatusTone(selected.status)}>{humanize(selected.status)}</Badge>
              </div>
              <dl className="bg-border grid grid-cols-2 gap-px sm:grid-cols-3 xl:grid-cols-6">
                {(
                  [
                    ["Seen", selected.recordsSeen],
                    ["Inserted", selected.recordsInserted],
                    ["Updated", selected.recordsUpdated],
                    ["Unchanged", selected.recordsUnchanged],
                    ["Candidates", selected.candidatesCreated],
                    ["Errors", selected.errorCount],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="bg-surface px-4 py-3">
                    <dt className="t-meta">{k}</dt>
                    <dd className="num mt-0.5 text-lg font-bold">{v.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
              <details className="border-border border-t px-5 py-3 text-sm">
                <summary className="text-primary cursor-pointer font-semibold">
                  Summary &amp; parameters
                </summary>
                <pre
                  tabIndex={0}
                  aria-label="Summary and parameters"
                  className="bg-surface-muted focus-visible:ring-primary relative mt-2 max-h-72 overflow-auto rounded-md p-2 text-xs focus-visible:ring-2 focus-visible:outline-none"
                >
                  {JSON.stringify({ params: selected.params, summary: selected.summary }, null, 2)}
                </pre>
              </details>
            </section>
            <WorkspaceSection
              id="errors"
              title="Errors in this run"
              description={`${errors.length} shown`}
            >
              {errors.length ? (
                <DataTable caption="Errors in this run" captionHidden>
                  <thead>
                    <tr>
                      <Th>Stage/code</Th>
                      <Th>School</Th>
                      <Th>Message</Th>
                      <Th className="text-right">HTTP</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {errors.map(({ e, school }) => (
                      <tr key={e.id} className="text-xs">
                        <Td className="font-mono">
                          {e.stage}/{e.code}
                        </Td>
                        <Td>{school ?? "—"}</Td>
                        <Td className="break-all">
                          {e.message}
                          {e.sourceUrl ? (
                            <span className="text-fg-muted block">{e.sourceUrl}</span>
                          ) : null}
                        </Td>
                        <TdNum>{e.httpStatus ?? ""}</TdNum>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              ) : (
                <p className="text-fg-muted text-sm">No errors.</p>
              )}
            </WorkspaceSection>
          </div>
        ) : (
          <EmptyState title="No runs yet">
            Ingestion runs appear here once a job has run.
          </EmptyState>
        )}
      </div>
    </div>
  );
}
