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
import { Field, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { ButtonLink } from "@/components/ui/button";
import { FilterTabs } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";

export const metadata: Metadata = { title: "Saved schools" };
export const dynamic = "force-dynamic";

const shortDate = (d: Date) =>
  new Date(d).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: DEFAULT_TIME_ZONE });

async function onRemove(fd: FormData) {
  "use server";
  backWith("/saved", await removeSavedSchool(str(fd, "id")), "Removed from your list.");
}

export default async function SavedPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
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

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Schools"
        title="Saved schools"
        description="Organize the schools you are researching. Status changes are kept as history, and notes are private to you."
        actions={
          <ButtonLink href="/schools" variant="secondary">
            Find more schools
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />
      {rows.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-h3">{filter ? humanize(filter) : "All saved schools"}</h2>
          <FilterTabs
            label="Filter by status"
            items={[
              { href: "/saved", label: "All", count: rows.length, current: !filter },
              ...SAVED_STATUSES.filter((s) => counts.get(s)).map((s) => ({
                href: `/saved?status=${s}`,
                label: humanize(s),
                count: counts.get(s),
                current: filter === s,
              })),
            ]}
          />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState
          title={rows.length ? "No schools with this status" : "You haven't saved any schools yet"}
          action={
            rows.length ? (
              <Link href="/saved" className="link text-sm font-semibold">
                Show all saved schools
              </Link>
            ) : (
              <ButtonLink href="/schools">Browse the directory</ButtonLink>
            )
          }
        >
          {rows.length
            ? "Choose another status above."
            : "Use “Save” in the directory or on any school profile. Each school you save is listed here, where you can set its status and keep private notes."}
        </EmptyState>
      ) : (
        <ul className="divide-border border-border divide-y rounded-lg border">
          {shown.map((r) => {
            const h = history.filter((x) => x.savedSchoolId === r.id);
            return (
              <li
                key={r.id}
                className="grid gap-x-6 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
              >
                <div className="min-w-0">
                  <Link
                    href={`/schools/${r.slug}`}
                    className="hover:text-primary leading-snug font-semibold hover:underline"
                  >
                    {r.name}
                  </Link>
                  <p className="t-meta">
                    {[r.city, r.state].filter(Boolean).join(", ") || "Location not reported"}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                    <span className="t-meta">Updated {shortDate(r.updatedAt)}</span>
                  </div>
                  {h.length ? (
                    <details className="mt-2 text-xs">
                      <summary className="text-fg-muted hover:text-fg cursor-pointer font-semibold">
                        Status history ({h.length})
                      </summary>
                      <ol className="border-border text-fg-muted mt-2 space-y-1 border-l pl-3">
                        {h.map((x) => (
                          <li key={x.id}>
                            <span className="num">{shortDate(x.changedAt)}</span>:{" "}
                            {x.fromStatus ? `${humanize(x.fromStatus)} → ` : ""}
                            {humanize(x.toStatus)}
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
                  <form action={onRemove} className="mt-2 -ml-4">
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmSubmit
                      message={`Remove ${r.name} from your saved schools?`}
                      variant="ghost"
                    >
                      Remove<span className="sr-only"> {r.name}</span>
                    </ConfirmSubmit>
                  </form>
                </div>
                <div className="min-w-0">
                  <form
                    action={onUpdate}
                    className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-start"
                  >
                    <input type="hidden" name="id" value={r.id} />
                    <Field label="Status" htmlFor={`status-${r.id}`}>
                      <Select id={`status-${r.id}`} name="status" defaultValue={r.status}>
                        {SAVED_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {humanize(s)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Private notes" htmlFor={`notes-${r.id}`}>
                      <Textarea
                        id={`notes-${r.id}`}
                        name="notes"
                        defaultValue={r.notes ?? ""}
                        placeholder="What stands out, questions to ask, visit plans…"
                        className="min-h-11"
                        rows={2}
                        maxLength={5000}
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <SubmitButton variant="secondary" size="sm">
                        Update<span className="sr-only"> {r.name}</span>
                      </SubmitButton>
                    </div>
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
