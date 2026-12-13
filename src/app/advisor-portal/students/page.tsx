import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { relationshipActions, type RelationshipAction } from "@/lib/advising/rules";
import { matchesRosterQuery, normalizeRosterQuery } from "@/lib/advising/roster";
import { scopeLabel } from "@/lib/advising/scopes";
import { respondToRelationship } from "@/server/actions/advising";
import { getAdvisorDashboard, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { PortalHeader } from "@/components/advising/portal-header";
import { RosterTable } from "@/components/advising/roster";
import { FlashMessage } from "@/components/ui/flash";
import { Input } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Students" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/students";

async function onRespond(fd: FormData) {
  "use server";
  const op = str(fd, "op") as RelationshipAction;
  const res = await respondToRelationship({
    relationshipId: str(fd, "relationshipId"),
    action: op,
  });
  backWith(
    PATH,
    res,
    op === "end" ? "Connection ended. The student's grants to you were revoked." : "Saved.",
  );
}

/**
 * Every student connected with this advisor and what each one shares. Read under the advisor's
 * own RLS scope (getAdvisorDashboard); a student's record opens only with an active connection.
 */
export default async function AdvisorStudentsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const { user } = await requireAdvisorPage(PATH);
  const d = await getAdvisorDashboard(user.id);
  const active = d.relationships.filter((r) => r.status === "active");
  const pending = d.relationships.filter(
    (r) => r.status === "pending" && relationshipActions(r, "advisor").includes("accept"),
  );
  const scopes = (id: string) => d.grants.filter((g) => g.studentId === id).map((g) => g.scope);
  const sharing = active.filter((r) => scopes(r.studentId).length > 0).length;
  const q = normalizeRosterQuery(sp.q);
  const shown = active.filter((r) =>
    matchesRosterQuery(q, {
      name: d.names.get(r.studentId)?.name,
      email: d.names.get(r.studentId)?.email,
      scopes: scopes(r.studentId).map(scopeLabel),
    }),
  );

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Students"
        description="Students connected with you and the categories each one chose to share. Open a student to read what they shared; anything they have not shared stays hidden, and they can revoke access at any time."
      />
      <FlashMessage sp={sp} />
      {pending.length ? (
        <p className="border-warning/30 bg-warning-soft text-warning rounded-lg border px-4 py-3 text-sm font-semibold">
          {pending.length} connection request{pending.length === 1 ? "" : "s"} waiting.{" "}
          <Link className="underline underline-offset-2" href="/advisor-portal#pending">
            Answer on the overview
          </Link>
        </p>
      ) : null}
      <WorkspaceSection
        id="roster"
        title="Connected students"
        description={`${active.length} connected · ${sharing} sharing at least one category or item`}
      >
        {active.length ? (
          <form method="get" role="search" className="mb-4 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[0.8125rem] font-semibold" htmlFor="q">
              Search your students
              <Input
                id="q"
                name="q"
                type="search"
                defaultValue={q}
                maxLength={100}
                placeholder="Name, email or shared category"
                className="w-72 max-w-full"
              />
            </label>
            <button type="submit" className={buttonClass("secondary", "md", "h-11")}>
              Search
            </button>
            {q ? (
              <>
                <Link
                  href={PATH}
                  className="text-fg-muted hover:text-primary h-11 text-sm leading-[2.75rem] font-semibold"
                >
                  Clear
                </Link>
                <p className="text-fg-muted w-full text-sm" role="status">
                  {shown.length} of {active.length} students match &ldquo;{q}&rdquo;
                </p>
              </>
            ) : null}
          </form>
        ) : null}
        {active.length && !shown.length ? (
          <EmptyState title="No connected students match">
            Search looks at the names, emails and shared categories of students connected with you.
          </EmptyState>
        ) : null}
        {shown.length ? (
          <RosterTable
            rows={shown}
            names={d.names}
            scopesFor={scopes}
            tz={DEFAULT_TIME_ZONE}
            onEnd={onRespond}
          />
        ) : null}
        {shown.length || active.length ? null : (
          <EmptyState title="No connected students yet">
            Students connect with your invite code, from the directory if you are listed, or by
            accepting an invitation you send. Nothing is shared until they choose.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
