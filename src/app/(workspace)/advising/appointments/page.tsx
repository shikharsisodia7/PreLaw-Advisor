import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE, formatDateOnly } from "@/lib/deadlines";
import {
  APPOINTMENT_MODES,
  APPOINTMENT_MODE_KEYS,
  APPOINTMENT_STATUS,
  labelOf,
} from "@/lib/advising/labels";
import { appointmentActions } from "@/lib/advising/rules";
import {
  TIME_ZONES,
  type TimeZoneId,
  appointmentZone,
  formatDayInZone,
  formatInZone,
  formatTimeInZone,
  isTimeZoneId,
  timeZoneLabel,
} from "@/lib/advising/time";
import { cancelAppointment, requestAppointment } from "@/server/actions/advising";
import { getStudentAppointments } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { StatusBadge } from "@/components/advising/advising-ui";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Advising appointments" };
export const dynamic = "force-dynamic";

async function onRequest(fd: FormData) {
  "use server";
  const res = await requestAppointment({
    advisorId: str(fd, "advisorId"),
    topic: str(fd, "topic"),
    mode: str(fd, "mode") as (typeof APPOINTMENT_MODE_KEYS)[number],
    preferredTimes: str(fd, "preferredTimes"),
    preferredDate: str(fd, "preferredDate"),
    timeZone: str(fd, "timeZone") as TimeZoneId,
    note: str(fd, "note"),
  });
  backWith(
    "/advising/appointments",
    res,
    "Appointment requested. Your advisor will confirm a time.",
  );
}

async function onCancel(fd: FormData) {
  "use server";
  const res = await cancelAppointment({ appointmentId: str(fd, "appointmentId") });
  backWith("/advising/appointments", res, "Appointment cancelled.");
}

export default async function StudentAppointmentsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/advising/appointments");
  const { appointments, advisors } = await getStudentAppointments(user.id);
  const tz = DEFAULT_TIME_ZONE;
  const formZone: TimeZoneId = isTimeZoneId(tz) ? tz : TIME_ZONES[0].id;
  const anyFallback = appointments.some(({ a }) => appointmentZone(a.timeZone, tz).fallback);

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Advising"
        title="Appointments"
        description="Request a meeting with an advisor you are connected with. Your advisor confirms a time and place."
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="request" title="Request an appointment">
        {advisors.length ? (
          <form action={onRequest} className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <Field label="Advisor" htmlFor="advisorId" required>
              <Select id="advisorId" name="advisorId" required>
                {advisors.map((a) => (
                  <option key={a.userId} value={a.userId}>
                    {a.displayName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Meeting type" htmlFor="mode" required>
              <Select id="mode" name="mode" defaultValue="video">
                {APPOINTMENT_MODE_KEYS.map((m) => (
                  <option key={m} value={m}>
                    {APPOINTMENT_MODES[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Topic" htmlFor="topic" required className="sm:col-span-2">
              <Input
                id="topic"
                name="topic"
                required
                maxLength={200}
                placeholder="For example: personal statement review"
              />
            </Field>
            <Field
              label="Preferred day (optional)"
              htmlFor="preferredDate"
              hint="Shown on your calendar as an unconfirmed appointment until your advisor confirms a time."
            >
              <Input id="preferredDate" name="preferredDate" type="date" />
            </Field>
            <Field
              label="Times that work for you"
              htmlFor="preferredTimes"
              hint="Up to 500 characters, for example: weekday afternoons after 3 PM."
            >
              <Textarea id="preferredTimes" name="preferredTimes" maxLength={500} rows={2} />
            </Field>
            <Field
              label="Your time zone"
              htmlFor="timeZone"
              hint="The zone your preferred times are in. Your advisor's confirmed time is shown in the zone they schedule it in."
            >
              <Select id="timeZone" name="timeZone" defaultValue={formZone}>
                {TIME_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Note for the advisor (optional)"
              htmlFor="note"
              hint="Up to 2,000 characters."
              className="sm:col-span-2"
            >
              <Textarea id="note" name="note" maxLength={2000} rows={3} />
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton pendingText="Sending…">Request appointment</SubmitButton>
            </div>
          </form>
        ) : (
          <EmptyState
            title="No connected advisors"
            action={
              <Link className="link" href="/advising">
                Connect with an advisor
              </Link>
            }
          >
            You can request appointments once an advisor accepts your connection.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="mine" title="Your appointments">
        {appointments.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {appointments.map(({ a, advisorName }) => {
              const canCancel = appointmentActions(a, "student").includes("cancel");
              const z = appointmentZone(a.timeZone, tz);
              return (
                <li key={a.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto]">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <strong className="text-base font-semibold">{a.topic}</strong>
                      <StatusBadge map={APPOINTMENT_STATUS} value={a.status} />
                    </p>
                    <p className="t-meta">
                      With {advisorName ?? "an advisor who is no longer active"} ·{" "}
                      {labelOf(APPOINTMENT_MODES, a.mode)} · requested{" "}
                      {formatDayInZone(a.createdAt, z.zone)}
                    </p>
                    {a.status === "confirmed" || a.status === "completed" ? (
                      <p>
                        <span className="font-medium">When:</span>{" "}
                        {formatInZone(a.scheduledStart, z.zone)}
                        {a.scheduledEnd
                          ? ` – ${formatTimeInZone(a.scheduledEnd, z.zone)}`
                          : ""}{" "}
                        <span className="text-fg-muted">
                          ({z.label} time{z.fallback ? ", site default" : ""})
                        </span>
                      </p>
                    ) : null}
                    {a.location ? (
                      <p>
                        <span className="font-medium">Where:</span> {a.location}
                      </p>
                    ) : null}
                    {a.preferredDate ? (
                      <p className="text-fg-muted">
                        Day you asked for: {formatDateOnly(a.preferredDate)}
                        {a.status === "requested" ? " (not confirmed)" : ""}
                      </p>
                    ) : null}
                    {a.preferredTimes ? (
                      <p className="text-fg-muted">
                        Your preferred times
                        {a.status === "requested" && !z.fallback ? ` (${z.label})` : ""}:{" "}
                        {a.preferredTimes}
                      </p>
                    ) : null}
                    {a.advisorResponse ? (
                      <p className="whitespace-pre-line">
                        <span className="font-medium">Advisor&rsquo;s note:</span>{" "}
                        {a.advisorResponse}
                      </p>
                    ) : null}
                  </div>
                  {canCancel ? (
                    <form action={onCancel}>
                      <input type="hidden" name="appointmentId" value={a.id} />
                      <ConfirmSubmit message="Cancel this appointment?">Cancel</ConfirmSubmit>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No appointments yet">
            Requests you send appear here with their status.
          </EmptyState>
        )}
        <p className="t-meta mt-3">
          Each appointment is shown in the time zone it was scheduled in.
          {anyFallback
            ? ` Appointments saved before time zones were recorded are shown in the site default, ${timeZoneLabel(tz)} time.`
            : ""}
        </p>
      </WorkspaceSection>
    </div>
  );
}
