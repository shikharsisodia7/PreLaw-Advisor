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
import { StatusBadge } from "@/components/advising/advising-ui";
import { PortalHeaderCard } from "@/components/advising/portal-header";
import { RosterTable } from "@/components/advising/roster";
import { Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";

export const metadata: Metadata = { title: "Overview" };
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

function respondLabel(a: RelationshipAction): string {
  if (a === "accept") return "Accept";
  if (a === "decline") return "Decline";
  return "Withdraw";
}

export default async function AdvisorDashboardPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const { user, profile } = await requireAdvisorPage("/advisor-portal");
  const d = await getAdvisorDashboard(user.id);
  const tz = DEFAULT_TIME_ZONE;
  const pending = d.relationships.filter((r) => r.status === "pending");
  const active = d.relationships.filter((r) => r.status === "active");
  const name = (id: string) => d.names.get(id)?.name ?? "Student";
  const scopes = (id: string) => d.grants.filter((g) => g.studentId === id).map((g) => g.scope);

  const ROSTER_PREVIEW = 8;
  const rosterNote =
    active.length > ROSTER_PREVIEW ? ` · showing the ${ROSTER_PREVIEW} most recent` : "";

  return (
    <div className="space-y-6">
      <PortalHeaderCard
        title={`Welcome, ${profile.displayName}`}
        aside={
          <dl className="grid grid-cols-3 gap-3 text-center">
            {(
              [
                ["Connected students", active.length, "/advisor-portal/students"],
                ["Requests waiting", pending.length, "#pending"],
                ["Open appointments", d.appointments.length, "/advisor-portal/appointments"],
              ] as const
            ).map(([label, n, href]) => (
              <div key={label} className="min-w-0">
                <dd className="num text-[1.75rem] leading-none font-bold">
                  <Link href={href} className="hover:text-primary hover:underline">
                    {n}
                  </Link>
                </dd>
                <dt className="t-meta mt-1.5 leading-tight">{label}</dt>
              </div>
            ))}
          </dl>
        }
      >
        <p>
          {labelOf(ROLE_LABELS, profile.role)}
          {profile.institution ? ` · ${profile.institution}` : ""}
        </p>
        <p className="mt-2">
          You see a student&rsquo;s records only after they connect with you and choose to share
          them, one category or item at a time. You can never change a student&rsquo;s records.
        </p>
      </PortalHeaderCard>
      <FlashMessage sp={sp} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <Panel
            id="pending"
            title="Connection requests"
            description={
              pending.length
                ? `${pending.length} waiting for your answer. Accepting shares nothing until the student chooses.`
                : "None waiting."
            }
            flush={pending.length > 0}
          >
            {pending.length ? (
              <ul className="divide-border divide-y">
                {pending.map((r) => (
                  <li
                    key={r.id}
                    className="grid gap-3 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto]"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">{name(r.studentId)}</p>
                      <p className="t-meta">
                        {d.names.get(r.studentId)?.email} ·{" "}
                        {r.requestedBy === "advisor" ? "you invited" : "requested"}{" "}
                        {formatDayInZone(r.createdAt, tz)}
                      </p>
                      {r.message ? (
                        <p className="bg-surface-muted mt-2 rounded-md px-3 py-2 whitespace-pre-line">
                          &ldquo;{r.message}&rdquo;
                        </p>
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
                            {respondLabel(a)}
                          </SubmitButton>
                        </form>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">
                Students connect with your invite code (see{" "}
                <Link className="link" href="/advisor-portal/profile">
                  Profile
                </Link>
                ), from the directory if you are listed, or by accepting an{" "}
                <Link className="link" href="/advisor-portal/invitations">
                  invitation
                </Link>{" "}
                you send.
              </p>
            )}
          </Panel>

          <Panel
            id="roster"
            title="Your students"
            description={`${active.length} connected${rosterNote}`}
            action={{ href: "/advisor-portal/students", label: "All students" }}
            flush={active.length > 0}
          >
            {active.length ? (
              <RosterTable
                rows={active.slice(0, ROSTER_PREVIEW)}
                names={d.names}
                scopesFor={scopes}
                tz={tz}
                onEnd={onRespond}
                flush
              />
            ) : (
              <EmptyState title="No connected students yet">
                When you accept a request, the student appears here. Nothing is shared until they
                choose.
              </EmptyState>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel
            id="appointments"
            title="Upcoming appointments"
            action={{ href: "/advisor-portal/appointments", label: "All" }}
            flush={d.appointments.length > 0}
          >
            {d.appointments.length ? (
              <ul className="divide-border divide-y text-sm">
                {d.appointments.map((a) => (
                  <li key={a.id} className="space-y-1 px-5 py-3 sm:px-6">
                    <p className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="font-semibold">{a.topic}</strong>
                      <StatusBadge map={APPOINTMENT_STATUS} value={a.status} />
                    </p>
                    <p className="t-meta">
                      {name(a.studentId)} ·{" "}
                      {a.scheduledStart
                        ? `${formatInZone(a.scheduledStart, appointmentZone(a.timeZone, tz).zone)} (${appointmentZone(a.timeZone, tz).label})`
                        : "Time not set yet"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">No requested or upcoming appointments.</p>
            )}
          </Panel>

          <Panel
            id="changes"
            title="Recent sharing changes"
            description="What students started or stopped sharing with you."
            flush={d.events.length > 0}
          >
            {d.events.length ? (
              <ul className="divide-border divide-y text-sm">
                {d.events.map((e) => (
                  <li key={e.id} className="px-5 py-3 sm:px-6">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{name(e.studentId)}</span>
                      <Badge tone={e.event === "granted" ? "success" : "neutral"}>
                        {e.event === "granted" ? "Shared" : "Revoked"}
                      </Badge>
                      <span>{scopeLabel(e.scope)}</span>
                    </p>
                    <p className="t-meta">{formatInZone(e.createdAt, tz)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">No sharing changes yet.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
