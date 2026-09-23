import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { humanize, toneForStatus } from "@/lib/status";
import { listApplications } from "@/server/workspace-queries";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Applications" };
export const dynamic = "force-dynamic";

export default async function ApplicationsPage() {
  const user = await requireUser("/applications");
  const apps = await listApplications(user.id);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Applications</h1>
          <p className="text-fg-muted mt-1 text-sm">
            One workspace per school and cycle: checklist, essays, recommendations, documents,
            decision and offers.
          </p>
        </div>
        <ButtonLink href="/schools">Add a school</ButtonLink>
      </header>
      {apps.length === 0 ? (
        <EmptyState
          title="No applications yet"
          action={<ButtonLink href="/schools">Browse schools</ButtonLink>}
        >
          Open a school page and choose “Add to my applications” to create a workspace with a
          checklist built from verified requirements.
        </EmptyState>
      ) : (
        <div className="border-border bg-surface overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">Your applications</caption>
            <thead className="bg-surface-muted text-fg-muted text-left text-xs">
              <tr>
                <th scope="col" className="px-4 py-2.5">
                  School
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Cycle
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Checklist
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Decision
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {apps.map((a) => (
                <tr key={a.id}>
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <Link
                      href={`/applications/${a.id}`}
                      className="hover:text-primary font-semibold hover:underline"
                    >
                      {a.schoolName}
                    </Link>
                    <div className="text-fg-muted text-xs">
                      {a.track === "part_time" ? "Part-time" : "Full-time"}
                      {a.earlyDecision ? " · Early Decision" : ""}
                    </div>
                  </th>
                  <td className="px-3 py-3">{a.cycleLabel}</td>
                  <td className="px-3 py-3">
                    <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div
                        className="bg-surface-muted h-2 w-24 rounded-full"
                        role="progressbar"
                        aria-valuenow={a.progress.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${a.schoolName} checklist`}
                      >
                        <div
                          className="bg-primary h-2 rounded-full"
                          style={{ width: `${a.progress.percent}%` }}
                        />
                      </div>
                      <span className="text-fg-muted text-xs">
                        {a.progress.applicable
                          ? `${a.progress.done}/${a.progress.applicable}`
                          : "—"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {a.decision ? (
                      <Badge tone={toneForStatus(a.decision.outcome)}>
                        {humanize(a.decision.outcome)}
                      </Badge>
                    ) : (
                      <span className="text-fg-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
