import type { Metadata } from "next";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { formatDayInZone } from "@/lib/advising/time";
import { requireUser } from "@/lib/session";
import { unsaveResource, updateSavedResourceNote } from "@/server/actions/resources";
import { backWith, str } from "@/server/forms";
import { listSavedResources } from "@/server/resources";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import {
  ExternalResourceLink,
  linkProblem,
  verificationText,
} from "@/components/resources/resource-row";

export const metadata: Metadata = { title: "Saved resources" };
export const dynamic = "force-dynamic";

const PATH = "/saved-resources";

async function onNote(fd: FormData) {
  "use server";
  const res = await updateSavedResourceNote({ id: str(fd, "id"), note: str(fd, "note") });
  backWith(PATH, res, "Note saved.");
}

async function onRemove(fd: FormData) {
  "use server";
  backWith(PATH, await unsaveResource(str(fd, "resourceId")), "Removed from your saved resources.");
}

export default async function SavedResourcesPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  const user = await requireUser(PATH);
  const sp = await searchParams;
  const rows = await listSavedResources(user.id);

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Preparation"
        title="Saved resources"
        description="Private to you. Official pages you bookmarked from the Resource Library, with your own notes."
        actions={
          <ButtonLink href="/resources" variant="secondary">
            Browse the Resource Library
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />
      <WorkspaceSection id="saved" title={`Your bookmarks (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            action={
              <ButtonLink href="/resources" size="sm" variant="secondary">
                Open the Resource Library
              </ButtonLink>
            }
          >
            Choose &ldquo;Save&rdquo; next to any resource in the library. It will be listed here,
            where you can keep a private note about why it matters to you.
          </EmptyState>
        ) : (
          <ul className="divide-border border-border divide-y rounded-lg border">
            {rows.map((s) => {
              const r = s.resource;
              const problem = r.status === "active" ? linkProblem(r) : null;
              return (
                <li
                  key={s.id}
                  className="grid gap-x-6 gap-y-4 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_20rem]"
                >
                  <div className="min-w-0">
                    <h3 className="text-[1.0625rem] leading-snug">
                      <ExternalResourceLink r={r} />
                    </h3>
                    <p className="text-fg-muted text-sm">{r.organization}</p>
                    <p className="mt-2 text-[0.9375rem]">{r.description}</p>
                    <p className="t-meta mt-1.5">
                      Saved {formatDayInZone(s.savedAt, DEFAULT_TIME_ZONE)} · {verificationText(r)}
                    </p>
                    {r.status === "retired" ? (
                      <p
                        role="note"
                        className="border-warning/40 bg-warning-soft mt-2 rounded-md border px-3 py-2 text-sm"
                      >
                        This resource has been retired from the library, usually because the page
                        moved or no longer matches its description. Your bookmark is kept; check the
                        organization&rsquo;s site before relying on it.
                      </p>
                    ) : null}
                    {problem ? (
                      <p
                        role="note"
                        className="border-warning/40 bg-warning-soft mt-2 rounded-md border px-3 py-2 text-sm"
                      >
                        {problem}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-3">
                    <form action={onNote} className="space-y-3">
                      <input type="hidden" name="id" value={s.id} />
                      <Field label="Note (private)" htmlFor={`note-${s.id}`}>
                        <Textarea
                          id={`note-${s.id}`}
                          name="note"
                          maxLength={500}
                          rows={2}
                          defaultValue={s.note ?? ""}
                        />
                      </Field>
                      <SubmitButton size="sm" variant="secondary">
                        Save note
                      </SubmitButton>
                    </form>
                    <form action={onRemove}>
                      <input type="hidden" name="resourceId" value={r.id} />
                      <ConfirmSubmit
                        message="Remove this resource from your saved list?"
                        variant="ghost"
                      >
                        Remove<span className="sr-only"> {r.title}</span>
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
