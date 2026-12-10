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
import { AdminHeader } from "@/components/admin/admin-ui";
import { buttonClass } from "@/components/ui/button";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";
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
    <div className="space-y-10">
      <AdminHeader
        section="Pipeline"
        title="Data jobs"
        description="Queue a data job, optionally for one school. Ingestion never runs inside a web request, and crawled findings still go to the review queue."
      />
      <FlashMessage sp={sp} />
      <WorkspaceSection
        id="request"
        title="Request a data job"
        description={
          <>
            A queued job runs on a trusted machine with <code>npm run data:queue</code> (for
            production, <code>PRELAW_ENV_FILE=.env.neon-prod npm run data:queue</code>). Nothing is
            published by the job alone.
          </>
        }
      >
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
