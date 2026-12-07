import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { APPOINTMENT_STATUS, ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { relationshipActions, type RelationshipAction } from "@/lib/advising/rules";
import { scopeLabel } from "@/lib/advising/scopes";
import { appointmentZone, formatDayInZone, formatInZone } from "@/lib/advising/time";
import { respondToRelationship } from "@/server/actions/advising";
import { getAdvisorDashboard, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { ScopeChips, StatusBadge } from "@/components/advising/advising-ui";
import { PortalHeader } from "@/components/advising/portal-header";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const DONE: Record<RelationshipAction, string> = {
  accept: "Student accepted. They choose what to share with you.",
  decline: "Request declined.",
  withdraw: "Request withdrawn.",
  end: "Connection ended. The student's grants to you were revoked.",
};

async function onRespond(fd: FormData) {
  "use server";
  const op = str(fd, "op") as RelationshipAction;
  const res = await respondToRelationship({
    relationshipId: str(fd, "relationshipId"),
    action: op,
  });
  backWith("/advisor-portal", res, DONE[op] ?? "Saved.");
}

export default async function AdvisorDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { user, profile } = await requireAdvisorPage("/advisor-portal");
  const d = await getAdvisorDashboard(user.id);
  const tz = DEFAULT_TIME_ZONE;
  const pending = d.relationships.filter((r) => r.status === "pending");
  const active = d.relationships.filter((r) => r.status === "active");
  const name = (id: string) => d.names.get(id)?.name ?? "Student";
  const scopes = (id: string) => d.grants.filter((g) => g.studentId === id).map((g) => g.scope);

  return (
    <div className="space-y-10">
      <PortalHeader
        title={`Welcome, ${profile.displayName}`}
        description={`${labelOf(ROLE_LABELS, profile.role)}${profile.institution ? ` · ${profile.institution}` : ""}. You see a student's records only after they connect with you and choose to share them. You can never change a student's records.`}
        current="/advisor-portal"
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="pending"
        title="Connection requests"
        description={`${pending.length} waiting`}
      >
        {pending.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {pending.map((r) => (
              <li key={r.id} className="grid gap-3 py-3.5 md:grid-cols-[1fr_auto]">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{name(r.studentId)}</p>
                  <p className="t-meta">
                    {d.names.get(r.studentId)?.email} · requested {formatDayInZone(r.createdAt, tz)}
                  </p>
                  {r.message ? (
                    <p className="mt-1 whitespace-pre-line">&ldquo;{r.message}&rdquo;</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {relationshipActions(r, "advisor").map((a) => (
                    <form key={a} action={onRespond}>
                      <input type="hidden" name="relationshipId" value={r.id} />
                      <input type="hidden" name="op" value={a} />
                      <SubmitButton
                        size="sm"
                        variant={a === "accept" ? "primary" : "secondary"}
                        pendingText="Working…"
                      >
                        {a === "accept" ? "Accept" : a === "decline" ? "Decline" : "Withdraw"}
                      </SubmitButton>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">
            No pending requests. Students connect with your invite code (see Profile), from the
            directory if you are listed, or by accepting an{" "}
            <Link className="link" href="/advisor-portal/invitations">
              invitation
            </Link>{" "}
            you send.
          </p>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="roster"
        title="Your students"
        description={`${active.length} connected`}
      >
        {active.length ? (
          <DataTable caption="Connected students and what each one shares with you" captionHidden>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Shares with you</Th>
                <Th>Connected</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {active.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Link
                      className="link font-semibold"
                      href={`/advisor-portal/students/${encodeURIComponent(r.studentId)}`}
                    >
                      {name(r.studentId)}
                    </Link>
                    <div className="t-meta">{d.names.get(r.studentId)?.email}</div>
                  </Td>
                  <Td>
                    <ScopeChips scopes={scopes(r.studentId)} />
                  </Td>
                  <Td className="whitespace-nowrap">
                    {formatDayInZone(r.respondedAt ?? r.createdAt, tz)}
                  </Td>
                  <Td>
                    <form action={onRespond}>
                      <input type="hidden" name="relationshipId" value={r.id} />
                      <input type="hidden" name="op" value="end" />
                      <ConfirmSubmit
                        variant="ghost"
                        message={`End your connection with ${name(r.studentId)}? Everything they share with you will be revoked.`}
                      >
                        End
                      </ConfirmSubmit>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No connected students yet">
            When you accept a request, the student appears here. Nothing is shared until they
            choose.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="appointments"
        title="Upcoming appointments"
        action={
          <Link className="link" href="/advisor-portal/appointments">
            All appointments
          </Link>
        }
      >
        {d.appointments.length ? (
          <ul className="divide-border border-border divide-y border-y text-sm">
            {d.appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <strong className="font-semibold">{a.topic}</strong> · {name(a.studentId)}{" "}
                  <StatusBadge map={APPOINTMENT_STATUS} value={a.status} />
                </span>
                <span className="t-meta">
                  {a.scheduledStart
                    ? `${formatInZone(a.scheduledStart, appointmentZone(a.timeZone, tz).zone)} (${appointmentZone(a.timeZone, tz).label})`
                    : "Time not set yet"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">No requested or upcoming appointments.</p>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="changes" title="Recent sharing changes">
        {d.events.length ? (
          <ul className="divide-border border-border divide-y border-y text-sm">
            {d.events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  {name(e.studentId)}{" "}
                  <Badge tone={e.event === "granted" ? "success" : "neutral"}>
                    {e.event === "granted" ? "shared" : "revoked"}
                  </Badge>{" "}
                  {scopeLabel(e.scope)}
                </span>
                <span className="t-meta">{formatInZone(e.createdAt, tz)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">No sharing changes yet.</p>
        )}
      </WorkspaceSection>
    </div>
  );
}
