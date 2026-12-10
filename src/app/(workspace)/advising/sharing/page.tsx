import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { scopeLabel } from "@/lib/advising/scopes";
import { formatDayInZone, formatInZone } from "@/lib/advising/time";
import { revokeAllForAdvisor } from "@/server/actions/advising";
import { backWith, str } from "@/server/forms";
import { getSharingHistory, getStudentAdvisingOverview } from "@/server/advising";
import { ScopeChips } from "@/components/advising/advising-ui";
import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/submit";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Sharing with advisors" };
export const dynamic = "force-dynamic";

async function onRevokeAll(fd: FormData) {
  "use server";
  backWith(
    "/advising/sharing",
    await revokeAllForAdvisor({ advisorId: str(fd, "advisorId") }),
    "You no longer share anything with this advisor.",
  );
}

/** Who made a sharing change: the student, or a closed connection. */
function changedBy(e: Readonly<{ byStudent: boolean; event: string }>): string {
  if (e.byStudent) return "You";
  if (e.event === "revoked") return "Connection closed";
  return "—";
}

export default async function SharingPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/advising/sharing");
  const [{ relationships, grants }, history] = await Promise.all([
    getStudentAdvisingOverview(user.id),
    getSharingHistory(user.id),
  ]);
  const active = relationships.filter((r) => r.rel.status === "active");

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Advising"
        title="Privacy & sharing"
        description="Nothing is shared by default. Each advisor sees only the categories and items you turn on for them, and you can revoke any of it at any time."
      />
      <FlashMessage sp={sp} />

      <ul className="grid gap-3 sm:grid-cols-3" aria-label="How sharing works">
        {[
          ["Off by default", "Connecting with an advisor shares nothing."],
          ["You choose", "Share one category or one essay or document at a time."],
          ["Revoke any time", "Revoking takes effect at once, and every change is logged."],
        ].map(([t, d]) => (
          <li key={t} className="bg-surface-muted border-border rounded-lg border px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="text-success h-4 w-4 shrink-0" aria-hidden />
              {t}
            </p>
            <p className="text-fg-muted mt-1 text-sm">{d}</p>
          </li>
        ))}
      </ul>

      <WorkspaceSection
        id="advisors"
        title="What each advisor can see"
        description="Advisors you are connected with, what you share with each, and since when."
      >
        {active.length ? (
          <DataTable caption="What each connected advisor can see" captionHidden>
            <thead>
              <tr>
                <Th>Advisor</Th>
                <Th>Can see</Th>
                <Th>Sharing since</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {active.map(({ rel, advisor }) => {
                const mine = grants.filter((g) => g.advisorId === rel.advisorId);
                const since = mine.length
                  ? new Date(Math.min(...mine.map((g) => g.grantedAt.getTime())))
                  : null;
                const who = advisor?.displayName ?? "this advisor";
                return (
                  <tr key={rel.id}>
                    <Td>
                      <span className="font-semibold">{advisor?.displayName ?? "Advisor"}</span>
                      {advisor?.institution ? (
                        <span className="t-meta block">{advisor.institution}</span>
                      ) : null}
                    </Td>
                    <Td className="min-w-48">
                      <ScopeChips scopes={mine.map((g) => g.scope)} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      {since ? (
                        formatDayInZone(since, DEFAULT_TIME_ZONE)
                      ) : (
                        <span className="text-fg-muted">—</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <ButtonLink
                          size="sm"
                          variant="secondary"
                          href={`/advising/sharing/${encodeURIComponent(rel.advisorId)}`}
                          aria-label={`Change what ${who} can see`}
                        >
                          Change
                        </ButtonLink>
                        {mine.length ? (
                          <form action={onRevokeAll}>
                            <input type="hidden" name="advisorId" value={rel.advisorId} />
                            <ConfirmSubmit
                              message={`Stop sharing everything with ${who}? You will stay connected.`}
                            >
                              Stop sharing <span className="sr-only">everything with {who}</span>
                            </ConfirmSubmit>
                          </form>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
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
          <DataTable caption="Sharing history" captionHidden>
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
                  <Td className="font-semibold">{e.advisorName}</Td>
                  <Td>
                    {scopeLabel(e.scope)}
                    {e.itemTitle ? `: ${e.itemTitle}` : ""}
                  </Td>
                  <Td>
                    <Badge tone={e.event === "granted" ? "success" : "neutral"}>
                      {e.event === "granted" ? "Shared" : "Revoked"}
                    </Badge>
                  </Td>
                  <Td>{changedBy(e)}</Td>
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
