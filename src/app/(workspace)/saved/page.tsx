import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { lawSchools, savedSchools, savedSchoolStatusHistory } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { humanize, SAVED_STATUSES, toneForStatus } from "@/lib/status";
import { removeSavedSchool, updateSavedSchool } from "@/server/actions/saved";
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Saved schools" };
export const dynamic = "force-dynamic";

export default async function SavedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/saved");
  const filter =
    sp.status && (SAVED_STATUSES as readonly string[]).includes(sp.status) ? sp.status : null;
  const { rows, history } = await withUserScope(user.id, async (tx) => {
    const rows = await tx
      .select({
        id: savedSchools.id,
        status: savedSchools.status,
        notes: savedSchools.notes,
        updatedAt: savedSchools.updatedAt,
        name: lawSchools.name,
        slug: lawSchools.slug,
        city: lawSchools.city,
        state: lawSchools.state,
      })
      .from(savedSchools)
      .innerJoin(lawSchools, eq(lawSchools.id, savedSchools.lawSchoolId))
      .orderBy(desc(savedSchools.updatedAt));
    const history = rows.length
      ? await tx
          .select()
          .from(savedSchoolStatusHistory)
          .where(
            inArray(
              savedSchoolStatusHistory.savedSchoolId,
              rows.map((r) => r.id),
            ),
          )
          .orderBy(desc(savedSchoolStatusHistory.changedAt))
      : [];
    return { rows, history };
  });
  const shown = filter ? rows.filter((r) => r.status === filter) : rows;
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);

  async function onUpdate(fd: FormData) {
    "use server";
    const res = await updateSavedSchool({
      id: str(fd, "id"),
      status: str(fd, "status") as (typeof SAVED_STATUSES)[number],
      notes: str(fd, "notes"),
    });
    backWith("/saved", res, "Saved school updated.");
  }
  async function onRemove(fd: FormData) {
    "use server";
    backWith("/saved", await removeSavedSchool(str(fd, "id")), "Removed from your list.");
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Saved schools</h1>
          <p className="text-fg-muted mt-1 text-sm">
            Organize your list. Status changes are kept as history.
          </p>
        </div>
        <ButtonLink href="/schools" variant="secondary">
          Find more schools
        </ButtonLink>
      </header>
      <FlashMessage sp={sp} />
      {rows.length ? (
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          <Link
            href="/saved"
            aria-current={!filter ? "true" : undefined}
            className="border-border aria-[current=true]:bg-primary-soft aria-[current=true]:text-primary-strong rounded-full border px-3 py-1 text-xs font-medium"
          >
            All ({rows.length})
          </Link>
          {SAVED_STATUSES.filter((s) => counts.get(s)).map((s) => (
            <Link
              key={s}
              href={`/saved?status=${s}`}
              aria-current={filter === s ? "true" : undefined}
              className="border-border aria-[current=true]:bg-primary-soft aria-[current=true]:text-primary-strong rounded-full border px-3 py-1 text-xs font-medium"
            >
              {humanize(s)} ({counts.get(s)})
            </Link>
          ))}
        </nav>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState
          title={rows.length ? "No schools with this status" : "You haven't saved any schools yet"}
          action={<ButtonLink href="/schools">Browse the directory</ButtonLink>}
        >
          Save schools from the directory or any school page to organize your research.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const h = history.filter((x) => x.savedSchoolId === r.id);
            return (
              <li key={r.id} className="border-border bg-surface rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/schools/${r.slug}`}
                      className="hover:text-primary font-serif text-lg font-semibold hover:underline"
                    >
                      {r.name}
                    </Link>
                    <p className="text-fg-muted text-xs">
                      {[r.city, r.state].filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                </div>
                <form
                  action={onUpdate}
                  className="mt-3 grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-start"
                >
                  <input type="hidden" name="id" value={r.id} />
                  <label className="sr-only" htmlFor={`status-${r.id}`}>
                    Status for {r.name}
                  </label>
                  <Select id={`status-${r.id}`} name="status" defaultValue={r.status}>
                    {SAVED_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {humanize(s)}
                      </option>
                    ))}
                  </Select>
                  <label className="sr-only" htmlFor={`notes-${r.id}`}>
                    Private notes for {r.name}
                  </label>
                  <Textarea
                    id={`notes-${r.id}`}
                    name="notes"
                    defaultValue={r.notes ?? ""}
                    placeholder="Private notes"
                    className="min-h-10"
                    maxLength={5000}
                  />
                  <SubmitButton variant="secondary" size="md">
                    Update
                  </SubmitButton>
                </form>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {h.length ? (
                    <details className="text-fg-muted text-xs">
                      <summary className="cursor-pointer">Status history ({h.length})</summary>
                      <ol className="mt-2 space-y-1">
                        {h.map((x) => (
                          <li key={x.id}>
                            {new Date(x.changedAt).toLocaleDateString("en-US")}:{" "}
                            {x.fromStatus ? `${humanize(x.fromStatus)} → ` : ""}
                            {humanize(x.toStatus)}
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : (
                    <span />
                  )}
                  <form action={onRemove}>
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmSubmit
                      message={`Remove ${r.name} from your saved schools?`}
                      variant="ghost"
                    >
                      Remove
                    </ConfirmSubmit>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
