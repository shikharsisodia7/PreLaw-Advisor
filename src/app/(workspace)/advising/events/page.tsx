import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { AUDIENCES, EVENT_KINDS, labelOf } from "@/lib/advising/labels";
import { formatInZone, formatTimeInZone } from "@/lib/advising/time";
import { cancelRegistration, registerForEvent } from "@/server/actions/advising";
import { getStudentEvents } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { STUDENT_NAV, SubNav } from "@/components/advising/advising-ui";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Advising events" };
export const dynamic = "force-dynamic";

async function onRegister(fd: FormData) {
  "use server";
  backWith(
    "/advising/events",
    await registerForEvent({ eventId: str(fd, "eventId") }),
    "You are registered.",
  );
}
async function onUnregister(fd: FormData) {
  "use server";
  backWith(
    "/advising/events",
    await cancelRegistration({ eventId: str(fd, "eventId") }),
    "Registration cancelled.",
  );
}

export default async function StudentEventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/advising/events");
  const now = new Date();
  const events = await getStudentEvents(user.id, now);

  return (
    <div className="space-y-10">
      <div>
        <WorkspaceHeader
          section="Advisor Center"
          title="Events"
          description="Workshops, information sessions and other events from advisors: open events, and events your own advisors hold for their students."
        />
        <SubNav label="Advisor Center" items={STUDENT_NAV} current="/advising/events" />
      </div>
      <FlashMessage sp={sp} />

      <WorkspaceSection id="upcoming" title="Upcoming events">
        {events.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {events.map((e) => {
              const started = e.startsAt.getTime() <= now.getTime();
              const full = e.capacity !== null && e.taken >= e.capacity;
              const mine = e.createdBy === user.id;
              return (
                <li key={e.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto]">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <strong className="text-base font-semibold">{e.title}</strong>
                      <Badge>{labelOf(EVENT_KINDS, e.kind)}</Badge>
                      {e.status === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
                      {e.registration === "registered" ? (
                        <Badge tone="success">You are registered</Badge>
                      ) : e.registration === "attended" ? (
                        <Badge tone="success">Attended (recorded by the host)</Badge>
                      ) : null}
                    </p>
                    <p>
                      {formatInZone(e.startsAt, e.timeZone)}
                      {e.endsAt ? ` – ${formatTimeInZone(e.endsAt, e.timeZone)}` : ""}
                    </p>
                    <p className="t-meta">
                      Hosted by {e.hostName} · {labelOf(AUDIENCES, e.audience)}
                      {e.capacity !== null
                        ? ` · ${Math.max(e.capacity - e.taken, 0)} of ${e.capacity} places left`
                        : ""}
                    </p>
                    {e.location ? <p>Location: {e.location}</p> : null}
                    {e.virtualUrl && e.registration === "registered" && e.status === "published" ? (
                      <p>
                        Online link:{" "}
                        <a
                          className="link break-all"
                          href={e.virtualUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {e.virtualUrl}
                        </a>
                      </p>
                    ) : e.virtualUrl ? (
                      <p className="t-meta">An online link is shown after you register.</p>
                    ) : null}
                    {e.description ? (
                      <p className="text-fg-muted whitespace-pre-line">{e.description}</p>
                    ) : null}
                  </div>
                  <div className="flex items-start">
                    {mine ? (
                      <span className="t-meta">You are hosting this event.</span>
                    ) : e.status === "cancelled" ? (
                      <span className="t-meta">This event was cancelled.</span>
                    ) : e.registration === "registered" ? (
                      <form action={onUnregister}>
                        <input type="hidden" name="eventId" value={e.id} />
                        <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                          Cancel registration
                        </SubmitButton>
                      </form>
                    ) : e.registration === "attended" ? (
                      <span className="t-meta">The host recorded your attendance.</span>
                    ) : started ? (
                      <span className="t-meta">Registration closed: the event has started.</span>
                    ) : full ? (
                      <span className="t-meta">Full</span>
                    ) : (
                      <form action={onRegister}>
                        <input type="hidden" name="eventId" value={e.id} />
                        <SubmitButton size="sm" pendingText="Registering…">
                          Register
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No upcoming events">
            When an advisor publishes an event open to you, it appears here.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
