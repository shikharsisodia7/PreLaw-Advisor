import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { scopeLabel } from "@/lib/advising/scopes";
import { formatInZone } from "@/lib/advising/time";
import { getSharingHistory, getStudentAdvisingOverview } from "@/server/advising";
import { ScopeChips, STUDENT_NAV, SubNav } from "@/components/advising/advising-ui";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Sharing with advisors" };
export const dynamic = "force-dynamic";

export default async function SharingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/advising/sharing");
  const [{ relationships, grants }, history] = await Promise.all([
    getStudentAdvisingOverview(user.id),
    getSharingHistory(user.id),
  ]);
  const active = relationships.filter((r) => r.rel.status === "active");

  return (
    <div className="space-y-10">
      <div>
        <WorkspaceHeader
          section="Advisor Center"
          title="Sharing"
          description="Nothing is shared by default. Each advisor sees only the categories and items you turn on for them, and you can revoke any of it at any time."
        />
        <SubNav label="Advisor Center" items={STUDENT_NAV} current="/advising/sharing" />
      </div>
      <FlashMessage sp={sp} />

      <WorkspaceSection id="advisors" title="What each advisor can see">
        {active.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {active.map(({ rel, advisor }) => (
              <li key={rel.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0 space-y-1.5">
                  <p className="font-semibold">{advisor?.displayName ?? "Advisor"}</p>
                  <ScopeChips
                    scopes={grants.filter((g) => g.advisorId === rel.advisorId).map((g) => g.scope)}
                  />
                </div>
                <Link
                  className="link text-sm"
                  href={`/advising/sharing/${encodeURIComponent(rel.advisorId)}`}
                >
                  Change what {advisor?.displayName ?? "this advisor"} can see
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No connected advisors"
            action={
              <Link href="/advising" className="link">
                Connect with an advisor
              </Link>
            }
          >
            You can share with an advisor once they accept your connection request.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="history"
        title="Sharing history"
        description="Every grant and revocation, newest first. This record cannot be edited or deleted."
      >
        {history.length ? (
          <DataTable caption="Sharing history">
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Advisor</Th>
                <Th>What</Th>
                <Th>Change</Th>
                <Th>By</Th>
              </tr>
            </thead>
            <tbody>
              {history.map((e) => (
                <tr key={e.id}>
                  <Td className="whitespace-nowrap">
                    {formatInZone(e.createdAt, DEFAULT_TIME_ZONE)}
                  </Td>
                  <Td>{e.advisorName}</Td>
                  <Td>
                    {scopeLabel(e.scope)}
                    {e.itemTitle ? `: ${e.itemTitle}` : ""}
                  </Td>
                  <Td>
                    <Badge tone={e.event === "granted" ? "success" : "neutral"}>
                      {e.event === "granted" ? "Shared" : "Revoked"}
                    </Badge>
                  </Td>
                  <Td>{e.byStudent ? "You" : e.event === "revoked" ? "Connection closed" : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="Nothing shared yet">
            You have not shared anything with an advisor.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
