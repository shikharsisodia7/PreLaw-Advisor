import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { AUDIENCES, RESOURCE_KINDS, labelOf } from "@/lib/advising/labels";
import { formatDayInZone } from "@/lib/advising/time";
import { getStudentResources } from "@/server/advising";
import { STUDENT_NAV, SubNav } from "@/components/advising/advising-ui";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Advising resources" };
export const dynamic = "force-dynamic";

function safeHttpUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:" ? p.toString() : null;
  } catch {
    return null;
  }
}

export default async function StudentResourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/advising/resources");
  const { resources, notes } = await getStudentResources(user.id);

  return (
    <div className="space-y-10">
      <div>
        <WorkspaceHeader
          section="Advisor Center"
          title="Resources"
          description="Guides and links advisors have published, and notes your advisors chose to share with you."
        />
        <SubNav label="Advisor Center" items={STUDENT_NAV} current="/advising/resources" />
      </div>
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="notes"
        title="Notes from your advisors"
        description="Only notes an advisor marked as shared with you."
      >
        {notes.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {notes.map(({ n, advisorName }) => (
              <li key={n.id} className="py-3.5 text-sm">
                <p className="t-meta">
                  {advisorName ?? "Advisor"} · {formatDayInZone(n.createdAt, DEFAULT_TIME_ZONE)}
                </p>
                <p className="mt-1 whitespace-pre-line">{n.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No shared notes">
            When an advisor shares a note with you, it appears here.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="resources" title="Published resources">
        {resources.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {resources.map(({ r, hostName }) => {
              const href = safeHttpUrl(r.url);
              return (
                <li key={r.id} className="space-y-1 py-3.5 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    {href ? (
                      <a
                        className="link font-semibold"
                        href={href}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {r.title}
                      </a>
                    ) : (
                      <strong className="font-semibold">{r.title}</strong>
                    )}
                    <Badge>{labelOf(RESOURCE_KINDS, r.kind)}</Badge>
                  </p>
                  <p className="t-meta">
                    From {hostName ?? "an advisor"} · {labelOf(AUDIENCES, r.audience)}
                  </p>
                  {r.description ? (
                    <p className="text-fg-muted whitespace-pre-line">{r.description}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No resources yet">
            Resources advisors publish for you appear here.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
