import type { Metadata } from "next";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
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
  toLocalInput,
} from "@/lib/advising/time";
import {
  cancelAppointment,
  completeAppointment,
  confirmAppointment,
  declineAppointment,
} from "@/server/actions/advising";
import { getAdvisorAppointments, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { StatusBadge } from "@/components/advising/advising-ui";
import { PortalHeader } from "@/components/advising/portal-header";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Appointments" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/appointments";

async function onConfirm(fd: FormData) {
  "use server";
  const res = await confirmAppointment({
    appointmentId: str(fd, "appointmentId"),
    start: str(fd, "start"),
    end: str(fd, "end"),
    timeZone: str(fd, "timeZone") as TimeZoneId,
    mode: str(fd, "mode") as (typeof APPOINTMENT_MODE_KEYS)[number],
    location: str(fd, "location"),
    response: str(fd, "response"),
  });
  backWith(PATH, res, "Appointment confirmed. The student sees the time and place.");
}
async function onDecline(fd: FormData) {
  "use server";
  const res = await declineAppointment({
    appointmentId: str(fd, "appointmentId"),
    response: str(fd, "response"),
  });
  backWith(PATH, res, "Request declined.");
}
async function onComplete(fd: FormData) {
  "use server";
  backWith(
    PATH,
    await completeAppointment({ appointmentId: str(fd, "appointmentId") }),
    "Marked completed.",
  );
}
async function onCancel(fd: FormData) {
  "use server";
  backWith(
    PATH,
    await cancelAppointment({ appointmentId: str(fd, "appointmentId") }),
    "Appointment cancelled.",
  );
}

export default async function AdvisorAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { user } = await requireAdvisorPage(PATH);
  const { rows, names } = await getAdvisorAppointments(user.id);
  const tz = DEFAULT_TIME_ZONE;
  const anyFallback = rows.some((r) => appointmentZone(r.timeZone, tz).fallback);
  const now = new Date();
  const open = rows.filter((r) => r.status === "requested" || r.status === "confirmed");
  const closed = rows.filter((r) => r.status !== "requested" && r.status !== "confirmed");
  const name = (id: string) => names.get(id)?.name ?? "Former student";

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Appointments"
        description="Confirm a requested appointment with a time and place, or decline it with a short response. Each appointment is shown, to you and to the student, in the time zone you schedule it in."
        current={PATH}
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="open" title="Requested and confirmed">
        {open.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {open.map((a) => {
              const acts = appointmentActions(a, "advisor", now);
              const z = appointmentZone(a.timeZone, tz);
              const formZone: TimeZoneId = isTimeZoneId(z.zone) ? z.zone : TIME_ZONES[0].id;
              return (
                <li key={a.id} className="space-y-4 py-5">
                  <div className="space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <strong className="text-base font-semibold">{a.topic}</strong>
                      <StatusBadge map={APPOINTMENT_STATUS} value={a.status} />
                    </p>
                    <p className="t-meta">
                      {name(a.studentId)} · prefers {labelOf(APPOINTMENT_MODES, a.mode)} · requested{" "}
                      {formatDayInZone(a.createdAt, z.zone)}
                    </p>
                    {a.preferredTimes ? (
                      <p>
                        Preferred times
                        {a.status === "requested" && !z.fallback
                          ? ` (student's time zone: ${z.label})`
                          : ""}
                        : {a.preferredTimes}
                      </p>
                    ) : null}
                    {a.studentNote ? (
                      <p className="whitespace-pre-line">Student&rsquo;s note: {a.studentNote}</p>
                    ) : null}
                    {a.status === "confirmed" ? (
                      <p>
                        <span className="font-medium">Scheduled:</span>{" "}
                        {formatInZone(a.scheduledStart, z.zone)}
                        {a.scheduledEnd
                          ? ` – ${formatTimeInZone(a.scheduledEnd, z.zone)}`
                          : ""}{" "}
                        <span className="text-fg-muted">
                          ({z.label} time{z.fallback ? ", site default" : ""})
                        </span>
                        {a.location ? ` · ${a.location}` : ""}
                      </p>
                    ) : null}
                  </div>
                  {acts.includes("confirm") ? (
                    <details
                      className="border-border rounded-md border px-4 py-3"
                      open={a.status === "requested"}
                    >
                      <summary className="cursor-pointer text-sm font-semibold">
                        {a.status === "requested" ? "Confirm a time" : "Reschedule"}
                      </summary>
                      <form
                        action={onConfirm}
                        className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                      >
                        <input type="hidden" name="appointmentId" value={a.id} />
                        <Field label="Start" htmlFor={`start-${a.id}`} required>
                          <Input
                            id={`start-${a.id}`}
                            name="start"
                            type="datetime-local"
                            required
                            defaultValue={
                              a.scheduledStart
                                ? toLocalInput(a.scheduledStart, formZone)
                                : undefined
                            }
                          />
                        </Field>
                        <Field label="End (optional)" htmlFor={`end-${a.id}`}>
                          <Input
                            id={`end-${a.id}`}
                            name="end"
                            type="datetime-local"
                            defaultValue={
                              a.scheduledEnd ? toLocalInput(a.scheduledEnd, formZone) : undefined
                            }
                          />
                        </Field>
                        <Field
                          label="Time zone"
                          htmlFor={`tz-${a.id}`}
                          hint={
                            a.status === "requested" && !z.fallback
                              ? "Set to the student's zone. Change it to schedule in yours."
                              : undefined
                          }
                        >
                          <Select id={`tz-${a.id}`} name="timeZone" defaultValue={formZone}>
                            {TIME_ZONES.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Meeting type" htmlFor={`mode-${a.id}`}>
                          <Select id={`mode-${a.id}`} name="mode" defaultValue={a.mode}>
                            {APPOINTMENT_MODE_KEYS.map((m) => (
                              <option key={m} value={m}>
                                {APPOINTMENT_MODES[m]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field
                          label="Location or call details"
                          htmlFor={`loc-${a.id}`}
                          className="sm:col-span-2"
                        >
                          <Input
                            id={`loc-${a.id}`}
                            name="location"
                            maxLength={300}
                            defaultValue={a.location ?? ""}
                          />
                        </Field>
                        <Field
                          label="Message to the student (optional)"
                          htmlFor={`resp-${a.id}`}
                          className="sm:col-span-2 lg:col-span-3"
                        >
                          <Textarea
                            id={`resp-${a.id}`}
                            name="response"
                            maxLength={2000}
                            rows={2}
                            defaultValue={a.advisorResponse ?? ""}
                          />
                        </Field>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <SubmitButton size="sm">
                            {a.status === "requested" ? "Confirm appointment" : "Save new time"}
                          </SubmitButton>
                        </div>
                      </form>
                    </details>
                  ) : null}
                  <div className="flex flex-wrap items-start gap-3">
                    {acts.includes("decline") ? (
                      <form action={onDecline} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="appointmentId" value={a.id} />
                        <Field label="Reason for declining (optional)" htmlFor={`dec-${a.id}`}>
                          <Input
                            id={`dec-${a.id}`}
                            name="response"
                            maxLength={2000}
                            className="w-72"
                          />
                        </Field>
                        <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                          Decline
                        </SubmitButton>
                      </form>
                    ) : null}
                    {acts.includes("complete") ? (
                      <form action={onComplete}>
                        <input type="hidden" name="appointmentId" value={a.id} />
                        <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                          Mark completed
                        </SubmitButton>
                      </form>
                    ) : a.status === "confirmed" ? (
                      <span className="t-meta self-center">
                        You can mark it completed once it has started.
                      </span>
                    ) : null}
                    {acts.includes("cancel") ? (
                      <form action={onCancel}>
                        <input type="hidden" name="appointmentId" value={a.id} />
                        <ConfirmSubmit message="Cancel this appointment? The student will see it as cancelled.">
                          Cancel appointment
                        </ConfirmSubmit>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No open appointments">
            Requests from your connected students appear here.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="closed" title="Past and closed">
        {closed.length ? (
          <ul className="divide-border border-border divide-y border-y text-sm">
            {closed.map((a) => {
              const z = appointmentZone(a.timeZone, tz);
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span>
                    <strong className="font-semibold">{a.topic}</strong> · {name(a.studentId)}{" "}
                    <StatusBadge map={APPOINTMENT_STATUS} value={a.status} />
                  </span>
                  <span className="t-meta">
                    {a.scheduledStart
                      ? `${formatInZone(a.scheduledStart, z.zone)} (${z.label})`
                      : formatDayInZone(a.updatedAt, z.zone)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">No past appointments.</p>
        )}
        {anyFallback ? (
          <p className="t-meta mt-3">
            Appointments saved before time zones were recorded are shown in the site default,{" "}
            {timeZoneLabel(tz)} time.
          </p>
        ) : null}
      </WorkspaceSection>
    </div>
  );
}
