import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { AUDIENCES, EVENT_KINDS, EVENT_STATUS, labelOf } from "@/lib/advising/labels";
import {
  attendanceCheck,
  canDeleteEvent,
  canEditEvent,
  eventTransition,
} from "@/lib/advising/rules";
import { formatInZone, formatTimeInZone } from "@/lib/advising/time";
import { deleteEvent, saveEvent, setAttendance, setEventStatus } from "@/server/actions/advising";
import { eventFormInput, getAdvisorEvent, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { StatusBadge } from "@/components/advising/advising-ui";
import { EventForm } from "@/components/advising/forms";
import { PortalHeader } from "@/components/advising/portal-header";
import { FlashMessage } from "@/components/ui/flash";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Event" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function onSave(fd: FormData) {
  "use server";
  const res = await saveEvent(eventFormInput(fd));
  backWith(`/advisor-portal/events/${str(fd, "id")}`, res, "Event saved.");
}
async function onStatus(fd: FormData) {
  "use server";
  const status = str(fd, "status") === "cancelled" ? "cancelled" : "published";
  const res = await setEventStatus({ id: str(fd, "id"), status });
  backWith(
    `/advisor-portal/events/${str(fd, "id")}`,
    res,
    status === "published" ? "Event published." : "Event cancelled.",
  );
}
async function onAttendance(fd: FormData) {
  "use server";
  const attended = str(fd, "attended") === "yes";
  const res = await setAttendance({ registrationId: str(fd, "registrationId"), attended });
  backWith(
    `/advisor-portal/events/${str(fd, "id")}`,
    res,
    attended ? "Marked as attended." : "Attendance removed.",
  );
}
async function onDelete(fd: FormData) {
  "use server";
  const res = await deleteEvent({ id: str(fd, "id") });
  if (!res.ok) backWith(`/advisor-portal/events/${str(fd, "id")}`, res);
  redirect(`/advisor-portal/events?ok=${encodeURIComponent("Draft deleted.")}`);
}

type AdvisorEventData = NonNullable<Awaited<ReturnType<typeof getAdvisorEvent>>>;
type AdvisorEvent = AdvisorEventData["event"];

function registrationsSummary(
  activeCount: number,
  capacity: AdvisorEvent["capacity"],
  attendedCount: number,
): string {
  const places = capacity !== null ? ` of ${capacity} places` : "";
  const attended = attendedCount ? ` · ${attendedCount} marked attended` : "";
  return `${activeCount} registered${places}${attended}`;
}

function EventStatusControls({ e }: Readonly<{ e: AdvisorEvent }>) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <StatusBadge map={EVENT_STATUS} value={e.status} />
      {eventTransition(e.status, "published").ok ? (
        <form action={onStatus}>
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="status" value="published" />
          <SubmitButton size="sm" pendingText="Publishing…">
            Publish
          </SubmitButton>
        </form>
      ) : null}
      {eventTransition(e.status, "cancelled").ok ? (
        <form action={onStatus}>
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="status" value="cancelled" />
          <ConfirmSubmit message="Cancel this event? Registered students will see it as cancelled. This cannot be undone.">
            Cancel event
          </ConfirmSubmit>
        </form>
      ) : null}
      {canDeleteEvent(e.status) ? (
        <form action={onDelete}>
          <input type="hidden" name="id" value={e.id} />
          <ConfirmSubmit variant="ghost" message="Delete this draft?">
            Delete draft
          </ConfirmSubmit>
        </form>
      ) : null}
    </div>
  );
}

function RegistrationsTable({
  e,
  named,
  names,
  attendanceOk,
}: Readonly<{
  e: AdvisorEvent;
  named: AdvisorEventData["registrations"];
  names: AdvisorEventData["names"];
  attendanceOk: boolean;
}>) {
  return (
    <DataTable caption="Registered students connected to you">
      <thead>
        <tr>
          <Th>Student</Th>
          <Th>Email</Th>
          <Th>Status</Th>
          <Th>Registered</Th>
          {attendanceOk ? (
            <Th>
              <span className="sr-only">Attendance</span>
            </Th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {named.map((r) => (
          <tr key={r.id}>
            <Td>{names.get(r.userId)!.name}</Td>
            <Td>{names.get(r.userId)!.email}</Td>
            <Td>{r.status === "attended" ? "Attended" : "Registered"}</Td>
            <Td className="whitespace-nowrap">{formatInZone(r.createdAt, DEFAULT_TIME_ZONE)}</Td>
            {attendanceOk ? (
              <Td>
                <form action={onAttendance}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="registrationId" value={r.id} />
                  <input
                    type="hidden"
                    name="attended"
                    value={r.status === "attended" ? "no" : "yes"}
                  />
                  <SubmitButton
                    variant={r.status === "attended" ? "ghost" : "secondary"}
                    size="sm"
                    pendingText="Saving…"
                  >
                    {r.status === "attended" ? "Undo" : "Mark attended"}
                    <span className="sr-only"> for {names.get(r.userId)!.name}</span>
                  </SubmitButton>
                </form>
              </Td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export default async function AdvisorEventPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const { user } = await requireAdvisorPage(`/advisor-portal/events/${id}`);
  const data = await getAdvisorEvent(user.id, id);
  if (!data) notFound();
  const { event: e, registrations, names } = data;
  const active = registrations.filter((r) => r.status !== "cancelled");
  const named = active.filter((r) => names.has(r.userId));
  const unnamed = active.length - named.length;
  const attendance = attendanceCheck(e);
  const attendedCount = named.filter((r) => r.status === "attended").length;

  return (
    <div className="space-y-10">
      <PortalHeader
        title={e.title}
        description={
          <>
            {labelOf(EVENT_KINDS, e.kind)} · {formatInZone(e.startsAt, e.timeZone)}
            {e.endsAt ? ` – ${formatTimeInZone(e.endsAt, e.timeZone)}` : ""} ·{" "}
            {labelOf(AUDIENCES, e.audience)}
          </>
        }
        actions={
          <Link className="link text-sm" href="/advisor-portal/events">
            All events
          </Link>
        }
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="status" title="Status">
        <EventStatusControls e={e} />
      </WorkspaceSection>

      <WorkspaceSection
        id="registrations"
        title="Registrations"
        description={registrationsSummary(active.length, e.capacity, attendedCount)}
      >
        {active.length && !attendance.ok ? (
          <p className="t-meta mb-3">{attendance.reason}</p>
        ) : null}
        {active.length ? (
          <>
            {named.length ? (
              <RegistrationsTable e={e} named={named} names={names} attendanceOk={attendance.ok} />
            ) : null}
            {unnamed > 0 ? (
              <p className="t-meta mt-3">
                {unnamed} other {unnamed === 1 ? "person is" : "people are"} registered. Names are
                shown, and attendance can be recorded, only for students connected to you.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-fg-muted text-sm">No registrations yet.</p>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="edit" title="Details">
        {canEditEvent(e.status) ? (
          <EventForm
            action={onSave}
            event={e}
            defaultTimeZone={e.timeZone}
            submitLabel="Save changes"
          />
        ) : (
          <p className="text-fg-muted text-sm">A cancelled event cannot be edited.</p>
        )}
      </WorkspaceSection>
    </div>
  );
}
