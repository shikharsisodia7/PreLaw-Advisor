import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import {
  PUBLICATION_LABELS,
  SAVED_STATUSES,
  SAVED_STATUS_LABELS,
  labelOf,
} from "@/lib/opportunities/labels";
import { removeSavedOpportunity, updateSavedOpportunity } from "@/server/actions/opportunities";
import { backWith, str } from "@/server/forms";
import { listSavedOpportunities } from "@/server/opportunities";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { closureNotice, listingClosure } from "@/lib/opportunities/availability";
import { AvailabilityBadge, DeadlineText } from "@/components/opportunities/availability";
import { sortTracked, statusCounts, trackedDates } from "@/lib/opportunities/tracking";

export const metadata: Metadata = { title: "Saved opportunities" };
export const dynamic = "force-dynamic";

const PATH = "/saved-opportunities";

async function onUpdate(fd: FormData) {
  "use server";
  const res = await updateSavedOpportunity({
    id: str(fd, "id"),
    status: str(fd, "status"),
    notes: str(fd, "notes"),
    ownDeadline: str(fd, "ownDeadline"),
    appliedOn: str(fd, "appliedOn"),
  });
  backWith(PATH, res, "Updated.");
}

async function onRemove(fd: FormData) {
  "use server";
  backWith(PATH, await removeSavedOpportunity(str(fd, "id")), "Removed from your list.");
}

export default async function SavedOpportunitiesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const user = await requireUser(PATH);
  const sp = await searchParams;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const rows = sortTracked(await listSavedOpportunities(user.id), today);
  const counts = statusCounts(rows);
  const upcoming = trackedDates(rows, today);

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Preparation"
        title="Saved opportunities"
        description="Private to you. Track where you are with each internship or program you saved from the Experience Finder, with your own target dates."
        actions={
          <>
            {upcoming.length ? (
              <a href="/api/deadlines/calendar" download className={buttonClass("secondary", "md")}>
                Export dates (.ics)
              </a>
            ) : null}
            <ButtonLink href="/experience" variant="secondary">
              Browse the Experience Finder
            </ButtonLink>
          </>
        }
      />
      <FlashMessage sp={sp} />
      {rows.length ? (
        <WorkspaceSection id="tracking" title="Where things stand">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            {SAVED_STATUSES.filter((st) => counts[st] > 0).map((st) => (
              <div key={st}>
                <dt className="t-eyebrow text-fg-muted">{SAVED_STATUS_LABELS[st]}</dt>
                <dd className="text-lg font-bold">{counts[st]}</dd>
              </div>
            ))}
          </dl>
          {upcoming.length ? (
            <div className="mt-5">
              <h3 className="t-eyebrow text-fg-muted">Upcoming dates</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {upcoming.slice(0, 8).map((d) => (
                  <li key={d.uid}>
                    <span className="font-semibold">{formatDateOnly(d.date)}</span> ·{" "}
                    {d.kind === "own_deadline" ? "Your target date" : "Published deadline"} ·{" "}
                    <Link className="link" href={`/experience/${d.slug}`}>
                      {d.title}
                    </Link>{" "}
                    <span className="text-fg-muted">({d.organization})</span>
                  </li>
                ))}
              </ul>
              <p className="t-meta mt-2">
                These dates are also in your calendar export and the deadlines page. Dates are
                calendar days; confirm cut-off times on the organization&rsquo;s own page.
              </p>
            </div>
          ) : null}
        </WorkspaceSection>
      ) : null}
      <WorkspaceSection id="saved" title={`Your list (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            action={
              <ButtonLink href="/experience" size="sm" variant="secondary">
                Find an opportunity
              </ButtonLink>
            }
          >
            Open a listing in the Experience Finder and choose &ldquo;Save opportunity&rdquo;. It
            will be listed here, where you can track your status and keep private notes.
          </EmptyState>
        ) : (
          <ul className="divide-border border-border divide-y rounded-lg border">
            {rows.map((r) => {
              const gone = !r.listing;
              const title = r.listing?.title ?? r.gone?.title ?? "Listing removed";
              const org = r.listing?.organization ?? r.gone?.organization ?? "";
              const closure = r.listing ? listingClosure(r.listing, today) : null;
              return (
                <li
                  key={r.id}
                  className="grid gap-x-6 gap-y-4 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_20rem]"
                >
                  <div className="min-w-0">
                    <h3 className="text-[1.0625rem] leading-snug font-bold">
                      {r.listing ? (
                        <Link
                          className="hover:text-primary underline-offset-4 hover:underline"
                          href={`/experience/${r.listing.slug}`}
                        >
                          {title}
                        </Link>
                      ) : (
                        title
                      )}
                    </h3>
                    {org ? <p className="text-fg-muted text-sm">{org}</p> : null}
                    {r.listing ? (
                      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
                        <div>
                          <dt className="t-eyebrow text-fg-muted">Deadline</dt>
                          <dd>
                            <DeadlineText listing={r.listing} />
                          </dd>
                        </div>
                        <div>
                          <dt className="t-eyebrow text-fg-muted">Availability</dt>
                          <dd>
                            <AvailabilityBadge
                              listing={r.listing}
                              today={today}
                              windowDays={r.listing.windowDays}
                            />
                          </dd>
                        </div>
                      </dl>
                    ) : null}
                    {closure ? (
                      <p
                        role="note"
                        className="border-warning/40 bg-warning-soft mt-2 rounded-md border px-3 py-2 text-sm"
                      >
                        <span className="font-semibold">
                          {
                            closureNotice(closure, {
                              recurring: r.listing?.recurrence === "recurring",
                            }).title
                          }
                          .
                        </span>{" "}
                        {r.listing?.recurrence === "recurring"
                          ? "This recurring program is between cycles. It stays on your list; check the organization’s own page for when the next cycle opens."
                          : "This listing is no longer open. It stays on your list; check the organization’s own page for a future cycle."}
                      </p>
                    ) : null}
                    {r.listing ? null : (
                      <p
                        role="note"
                        className="border-warning/40 bg-warning-soft mt-2 rounded-md border px-3 py-2 text-sm"
                      >
                        This listing is no longer published
                        {r.gone
                          ? ` (${labelOf(PUBLICATION_LABELS, r.gone.publicationStatus).toLowerCase()})`
                          : ""}
                        . It may have closed or changed. Check the organization&rsquo;s own page.
                        You can keep it here or remove it; its status and notes can no longer be
                        edited.
                      </p>
                    )}
                    <p className="t-meta mt-2">
                      Status: {labelOf(SAVED_STATUS_LABELS, r.status)}
                      {r.ownDeadline ? ` · Your target date: ${formatDateOnly(r.ownDeadline)}` : ""}
                      {r.appliedOn ? ` · Applied ${formatDateOnly(r.appliedOn)}` : ""}
                      {r.notes ? ` · Notes: ${r.notes}` : ""}
                    </p>
                  </div>
                  <div className="space-y-3">
                    {!gone ? (
                      <form action={onUpdate} className="space-y-3">
                        <input type="hidden" name="id" value={r.id} />
                        <Field label="Status" htmlFor={`status-${r.id}`}>
                          <Select id={`status-${r.id}`} name="status" defaultValue={r.status}>
                            {SAVED_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {SAVED_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                          <Field
                            label="Your target date"
                            htmlFor={`own-${r.id}`}
                            hint="Optional. Your own date to finish."
                          >
                            <Input
                              id={`own-${r.id}`}
                              name="ownDeadline"
                              type="date"
                              defaultValue={r.ownDeadline ?? ""}
                            />
                          </Field>
                          <Field label="Date applied" htmlFor={`applied-${r.id}`}>
                            <Input
                              id={`applied-${r.id}`}
                              name="appliedOn"
                              type="date"
                              max={today}
                              defaultValue={r.appliedOn ?? ""}
                            />
                          </Field>
                        </div>
                        <Field label="Notes (private)" htmlFor={`notes-${r.id}`}>
                          <Textarea
                            id={`notes-${r.id}`}
                            name="notes"
                            maxLength={2000}
                            rows={2}
                            defaultValue={r.notes ?? ""}
                          />
                        </Field>
                        <SubmitButton size="sm" variant="secondary">
                          Save changes
                        </SubmitButton>
                      </form>
                    ) : null}
                    <form action={onRemove}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmSubmit
                        message="Remove this opportunity from your list?"
                        variant="ghost"
                      >
                        Remove<span className="sr-only"> {title}</span>
                      </ConfirmSubmit>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </WorkspaceSection>
    </div>
  );
}
