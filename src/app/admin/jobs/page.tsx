import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { authUser, ingestionJobRequests, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { cancelDataJob } from "@/server/actions/jobs";
import { JOB_LABELS, JobRequestForm } from "@/components/admin/job-request-form";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/jobs");
  const sp = await searchParams;
  const rows = await getDb()
    .select({
      r: ingestionJobRequests,
      slug: lawSchools.slug,
      school: lawSchools.name,
      who: authUser.email,
    })
    .from(ingestionJobRequests)
    .leftJoin(lawSchools, eq(lawSchools.id, ingestionJobRequests.lawSchoolId))
    .leftJoin(authUser, eq(authUser.id, ingestionJobRequests.requestedBy))
    .orderBy(desc(ingestionJobRequests.createdAt))
    .limit(100);
  return (
    <div className="space-y-8">
      <FlashMessage sp={sp} />
      <section className="space-y-3">
        <h2 className="t-h3">Request a data job</h2>
        <p className="text-fg-muted max-w-3xl text-sm">
          Ingestion never runs inside a web request. A queued job runs on a trusted machine with{" "}
          <code>npm run data:queue</code> (for production,{" "}
          <code>PRELAW_ENV_FILE=.env.neon-prod npm run data:queue</code>
          ). Crawled findings still go to the review queue; nothing is published by the job alone.
        </p>
        <JobRequestForm returnTo="/admin/jobs" />
      </section>
      <section className="space-y-3">
        <h2 className="t-h3">Requests</h2>
        {rows.length === 0 ? (
          <EmptyState title="No requests yet">Queued jobs appear here.</EmptyState>
        ) : (
          <div className="border-border overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">Data job requests</caption>
              <thead className="bg-surface-muted text-left">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Requested
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Job
                  </th>
                  <th scope="col" className="px-3 py-2">
                    School
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Reason
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {rows.map(({ r, slug, school, who }) => (
                  <tr key={r.id}>
                    <td className="text-fg-muted px-3 py-2 whitespace-nowrap">
                      {r.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                      <div className="text-xs">{who ?? ""}</div>
                    </td>
                    <td className="px-3 py-2">
                      {JOB_LABELS[r.job] ?? r.job}
                      {Object.keys(r.args).length ? (
                        <div className="text-fg-muted text-xs">{JSON.stringify(r.args)}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      {slug ? (
                        <Link className="link" href={`/admin/health/${slug}`}>
                          {school}
                        </Link>
                      ) : (
                        "All schools"
                      )}
                    </td>
                    <td className="px-3 py-2">{r.reason ?? ""}</td>
                    <td className="px-3 py-2">
                      <Badge
                        tone={
                          r.status === "succeeded"
                            ? "success"
                            : r.status === "failed"
                              ? "danger"
                              : r.status === "queued"
                                ? "warning"
                                : "info"
                        }
                      >
                        {humanize(r.status)}
                      </Badge>
                      {r.runId ? (
                        <div className="text-xs">
                          <Link className="link" href="/admin/runs">
                            run {r.runId.slice(0, 8)}
                          </Link>
                        </div>
                      ) : null}
                      {r.error ? (
                        <div className="text-danger text-xs">{r.error.slice(0, 200)}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      {r.status === "queued" ? (
                        <form action={cancelDataJob}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className="link text-xs">
                            Cancel
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
