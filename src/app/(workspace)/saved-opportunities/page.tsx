import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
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
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { closureNotice, listingClosure } from "@/lib/opportunities/availability";
import { AvailabilityBadge, DeadlineText } from "@/components/opportunities/availability";

export const metadata: Metadata = { title: "Saved opportunities" };
export const dynamic = "force-dynamic";

const PATH = "/saved-opportunities";

async function onUpdate(fd: FormData) {
  "use server";
  const res = await updateSavedOpportunity({
    id: str(fd, "id"),
    status: str(fd, "status"),
    notes: str(fd, "notes"),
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
  const rows = await listSavedOpportunities(user.id);
  const today = todayIn(DEFAULT_TIME_ZONE);

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Preparation"
        title="Saved opportunities"
        description="Private to you. Track where you are with each internship or program you saved from the Experience Finder."
        actions={
          <ButtonLink href="/experience" variant="secondary">
            Browse the Experience Finder
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />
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
                        <span className="font-semibold">{closureNotice(closure).title}.</span> This
                        listing is no longer open. It stays on your list; check the
                        organization&rsquo;s own page for a future cycle.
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
