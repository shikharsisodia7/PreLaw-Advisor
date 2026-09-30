import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { ingestionErrors, ingestionRuns, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <ul className="divide-border border-border bg-surface relative max-h-[75vh] divide-y overflow-y-auto rounded-xl border text-sm">
        {runs.map((r) => (
          <li key={r.id}>
            <a
              href={`/admin/runs?run=${r.id}`}
              aria-current={r.id === selected?.id ? "true" : undefined}
              className="hover:bg-surface-muted aria-[current=true]:bg-primary-soft block px-3 py-2"
            >
              <div className="flex justify-between">
                <span className="font-medium">
                  {r.job}
                  {r.dryRun ? " (dry run)" : ""}
                </span>
                <Badge
                  tone={
                    r.status === "succeeded"
                      ? "success"
                      : r.status === "partial"
                        ? "warning"
                        : r.status === "running"
                          ? "info"
                          : "danger"
                  }
                >
                  {r.status}
                </Badge>
              </div>
              <div className="text-fg-muted text-xs">
                {new Date(r.startedAt).toLocaleString("en-US")} · {r.errorCount} errors
              </div>
            </a>
          </li>
        ))}
      </ul>
      {selected ? (
        <div className="min-w-0 space-y-4">
          <div className="border-border bg-surface rounded-xl border p-4 text-sm">
            <h2 className="text-lg font-semibold">{selected.job} run</h2>
            <p className="text-fg-muted">
              Started {new Date(selected.startedAt).toLocaleString("en-US")}
              {selected.finishedAt
                ? ` · finished ${new Date(selected.finishedAt).toLocaleString("en-US")}`
                : " · still running"}{" "}
              · triggered by {selected.triggeredBy}
            </p>
            <p className="mt-2">
              Seen {selected.recordsSeen.toLocaleString()} · inserted{" "}
              {selected.recordsInserted.toLocaleString()} · updated{" "}
              {selected.recordsUpdated.toLocaleString()} · unchanged{" "}
              {selected.recordsUnchanged.toLocaleString()} · candidates{" "}
              {selected.candidatesCreated.toLocaleString()} · errors {selected.errorCount}
            </p>
            <details className="mt-2">
              <summary className="text-primary cursor-pointer">Summary &amp; parameters</summary>
              <pre className="bg-surface-muted relative mt-2 max-h-72 overflow-auto rounded p-2 text-xs">
                {JSON.stringify({ params: selected.params, summary: selected.summary }, null, 2)}
              </pre>
            </details>
          </div>
          <div className="border-border bg-surface relative overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[40rem] text-xs">
              <caption className="sr-only">Errors in this run</caption>
              <thead className="bg-surface-muted text-fg-muted text-left">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Stage/code
                  </th>
                  <th scope="col" className="px-3 py-2">
                    School
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Message
                  </th>
                  <th scope="col" className="px-3 py-2">
                    HTTP
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {errors.map(({ e, school }) => (
                  <tr key={e.id}>
                    <td className="px-3 py-1.5 font-mono">
                      {e.stage}/{e.code}
                    </td>
                    <td className="px-3 py-1.5">{school ?? "—"}</td>
                    <td className="px-3 py-1.5 break-all">
                      {e.message}
                      {e.sourceUrl ? (
                        <span className="text-fg-muted block">{e.sourceUrl}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-1.5">{e.httpStatus ?? ""}</td>
                  </tr>
                ))}
                {errors.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-fg-muted px-3 py-3">
                      No errors.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-fg-muted">No runs yet.</p>
      )}
    </div>
  );
}
