import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { authUser, ingestionJobRequests, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { STALE_AFTER_HOURS } from "@/ingest/job-queue";
import { cancelDataJob } from "@/server/actions/jobs";
import { JOB_LABELS, JobRequestForm } from "@/components/admin/job-request-form";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { AdminHeader } from "@/components/admin/admin-ui";
import { buttonClass } from "@/components/ui/button";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";
import { EmptyState } from "@/components/ui/states";

export const dynamic = "force-dynamic";

function jobStatusTone(status: string): "success" | "danger" | "warning" | "info" {
  if (status === "succeeded") return "success";
  if (status === "failed") return "danger";
  if (status === "queued") return "warning";
  return "info";
}

export default async function JobsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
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
  const [q] = (
    await getDb().execute<{
      last_picked_up: string | null;
      oldest_queued: string | null;
      queued: number;
      running: number;
    }>(sql`
      select to_char((select max(started_at) from ingestion_job_requests) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as last_picked_up,
             to_char((select min(created_at) from ingestion_job_requests where status = 'queued') at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as oldest_queued,
             (select count(*)::int from ingestion_job_requests where status = 'queued') as queued,
             (select count(*)::int from ingestion_job_requests where status = 'running') as running`)
  ).rows;
  const stamp = (v: string | null | undefined) => (v ? `${v} UTC` : null);
  return (
    <div className="space-y-10">
      <AdminHeader
        section="Pipeline"
        title="Data jobs"
        description="Queue a data job, optionally for one school. A queued job is a request: ingestion never runs inside a web request, and crawled findings still go to the review queue."
      />
      <FlashMessage sp={sp} />
      <WorkspaceSection
        id="request"
        title="Request a data job"
        description={
          <>
            Queued jobs are run by the scheduled GitHub workflow <strong>Data jobs</strong> (every
            six hours) once the site owner has set the repository secret{" "}
            <code>PRELAW_DATABASE_URL</code>, or by an operator with <code>npm run data:queue</code>{" "}
            on a trusted machine. Until one of those runs, a request stays queued. Nothing is
            published by the job alone.
          </>
        }
      >
        <dl className="mb-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-fg-muted">Last request picked up by a runner</dt>
            <dd className="num font-semibold">{stamp(q?.last_picked_up) ?? "Never"}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Waiting</dt>
            <dd className="num font-semibold">
              {q?.queued ?? 0}
              {q?.oldest_queued ? (
                <span className="text-fg-muted font-normal">
                  {" "}
                  (oldest since {stamp(q.oldest_queued)})
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted">Running now</dt>
            <dd className="num font-semibold">{q?.running ?? 0}</dd>
          </div>
        </dl>
        <p className="text-fg-muted mb-4 text-xs">
          A request still running after {STALE_AFTER_HOURS} hours is marked failed the next time the
          runner starts, with the reason on the request.
        </p>
        <div className="bg-surface-muted border-border rounded-lg border px-4 py-4 sm:px-5">
          <JobRequestForm returnTo="/admin/jobs" />
        </div>
      </WorkspaceSection>
      <WorkspaceSection id="requests" title="Requests" description={`${rows.length} most recent`}>
        {rows.length === 0 ? (
          <EmptyState title="No requests yet">Queued jobs appear here.</EmptyState>
        ) : (
          <DataTable caption="Data job requests" captionHidden>
            <thead>
              <tr>
                <Th>Requested</Th>
                <Th>Job</Th>
                <Th>School</Th>
                <Th>Reason</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, slug, school, who }) => (
                <tr key={r.id} className="hover:bg-surface-muted">
                  <Td className="text-fg-muted whitespace-nowrap">
                    {r.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    <div className="text-xs">{who ?? ""}</div>
                  </Td>
                  <Td className="font-semibold">
                    {JOB_LABELS[r.job] ?? r.job}
                    {Object.keys(r.args).length ? (
                      <div className="text-fg-muted font-mono text-xs font-normal">
                        {JSON.stringify(r.args)}
                      </div>
                    ) : null}
                  </Td>
                  <Td>
                    {slug ? (
                      <Link className="link" href={`/admin/health/${slug}`}>
                        {school}
                      </Link>
                    ) : (
                      <span className="text-fg-muted">All schools</span>
                    )}
                  </Td>
                  <Td>{r.reason ?? ""}</Td>
                  <Td>
                    <Badge tone={jobStatusTone(r.status)}>{humanize(r.status)}</Badge>
                    {r.runId ? (
                      <div className="mt-1 text-xs">
                        <Link className="link" href={`/admin/runs?run=${r.runId}`}>
                          run {r.runId.slice(0, 8)}
                        </Link>
                      </div>
                    ) : null}
                    {r.error ? (
                      <div className="text-danger mt-1 text-xs">{r.error.slice(0, 200)}</div>
                    ) : null}
                  </Td>
                  <Td className="text-right">
                    {r.status === "queued" ? (
                      <form action={cancelDataJob}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className={buttonClass("secondary", "sm")}>
                          Cancel
                        </button>
                      </form>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </WorkspaceSection>
    </div>
  );
}
