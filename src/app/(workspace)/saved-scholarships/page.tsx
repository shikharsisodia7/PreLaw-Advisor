import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE, formatDateOnly, relativeLabel, todayIn } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { SAVED_SCHOLARSHIP_STATUSES } from "@/db/schema/scholarships";
import { SAVED_SCHOLARSHIP_STATUS_LABELS, amountLabel, formatUsd } from "@/lib/scholarships/labels";
import { removeSavedScholarship, updateSavedScholarship } from "@/server/actions/scholarships";
import { backWith, str } from "@/server/forms";
import { listSavedScholarships, type SavedScholarshipRow } from "@/server/scholarships";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { StatGrid } from "@/components/workspace/filter-tabs";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { ScholarshipDeadline, StatusBadge } from "@/components/scholarships/scholarship-row";

export const metadata: Metadata = { title: "Saved scholarships" };
export const dynamic = "force-dynamic";

const PATH = "/saved-scholarships";

async function onUpdate(fd: FormData) {
  "use server";
  const res = await updateSavedScholarship({
    id: str(fd, "id"),
    status: str(fd, "status"),
    notes: str(fd, "notes"),
    myDeadline: str(fd, "myDeadline"),
    awardAmountUsd: str(fd, "awardAmountUsd"),
    awardNote: str(fd, "awardNote"),
  });
  backWith(PATH, res, "Updated.");
}

async function onRemove(fd: FormData) {
  "use server";
  backWith(PATH, await removeSavedScholarship(str(fd, "id")), "Removed from your list.");
}

function countBy(rows: SavedScholarshipRow[], status: string) {
  return rows.filter((r) => r.status === status).length;
}

export default async function SavedScholarshipsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  const user = await requireUser(PATH);
  const sp = await searchParams;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const rows = await listSavedScholarships(user.id, today);
  const awardedTotal = rows.reduce(
    (sum, r) => sum + (r.status === "awarded" ? (r.awardAmountUsd ?? 0) : 0),
    0,
  );

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Finances"
        title="Saved scholarships"
        description="Private to you. Track each outside scholarship from interest to decision, set your own target date, and record what you win. Dated deadlines appear on your deadlines calendar and in notifications."
        actions={
          <ButtonLink href="/scholarships" variant="secondary">
            Browse the Scholarship Finder
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />
      {rows.length ? (
        <StatGrid
          items={[
            { label: "Saved", value: rows.length },
            {
              label: "In progress",
              value: countBy(rows, "interested") + countBy(rows, "preparing"),
            },
            { label: "Submitted", value: countBy(rows, "submitted") },
            {
              label: "Awarded",
              value: countBy(rows, "awarded"),
              note: awardedTotal ? `${formatUsd(awardedTotal)} recorded` : undefined,
            },
          ]}
        />
      ) : null}
      {awardedTotal > 0 ? (
        <p className="text-sm">
          Awards you record here are listed on{" "}
          <Link className="link" href="/costs#outside-awards">
            Offers &amp; cost calculator
          </Link>
          . Add them to a{" "}
          <Link className="link" href="/finances">
            cost scenario
          </Link>{" "}
          as grants if you want them in your estimate.
        </p>
      ) : null}
      <WorkspaceSection id="saved" title={`Your list (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            action={
              <ButtonLink href="/scholarships" size="sm" variant="secondary">
                Find a scholarship
              </ButtonLink>
            }
          >
            Open a scholarship in the Scholarship Finder and choose &ldquo;Save scholarship&rdquo;.
            It will be listed here, where you can track your application, keep private notes and set
            your own deadline.
          </EmptyState>
        ) : (
          <ul className="divide-border border-border divide-y rounded-lg border">
            {rows.map((r) => (
              <SavedItem key={r.id} r={r} today={today} />
            ))}
          </ul>
        )}
      </WorkspaceSection>
    </div>
  );
}

function SavedItem({ r, today }: Readonly<{ r: SavedScholarshipRow; today: string }>) {
  const s = r.scholarship;
  const title = s?.name ?? r.gone?.name ?? "Scholarship no longer listed";
  const provider = s?.provider ?? r.gone?.provider ?? "";
  return (
    <li className="grid gap-x-6 gap-y-4 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <h3 className="text-[1.0625rem] leading-snug font-bold">
          {s ? (
            <Link
              className="hover:text-primary underline-offset-4 hover:underline"
              href={`/scholarships/${s.slug}`}
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        {provider ? <p className="text-fg-muted text-sm">{provider}</p> : null}
        {s ? (
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
            <div>
              <dt className="t-eyebrow text-fg-muted">Amount</dt>
              <dd>{amountLabel(s)}</dd>
            </div>
            <div>
              <dt className="t-eyebrow text-fg-muted">Provider deadline</dt>
              <dd>
                <ScholarshipDeadline s={s} withCycle />
              </dd>
            </div>
            <div>
              <dt className="t-eyebrow text-fg-muted">Status</dt>
              <dd>
                <StatusBadge status={s.status} />
              </dd>
            </div>
            {r.myDeadline ? (
              <div>
                <dt className="t-eyebrow text-fg-muted">My deadline</dt>
                <dd>
                  {formatDateOnly(r.myDeadline)}{" "}
                  <span className="t-meta">({relativeLabel(r.myDeadline, today)})</span>
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p
            role="note"
            className="border-warning/40 bg-warning-soft mt-2 rounded-md border px-3 py-2 text-sm"
          >
            This scholarship is no longer listed in the Scholarship Finder (a reviewer withdrew it,
            for example because its page changed or disappeared). Check the provider&rsquo;s own
            page. You can keep it here or remove it; its tracking can no longer be edited.
          </p>
        )}
        {s && s.status === "closed" ? (
          <p className="t-meta mt-2">
            The provider&rsquo;s published deadline has passed or applications are closed. If this
            scholarship recurs, watch the provider&rsquo;s page for the next cycle.
          </p>
        ) : null}
        <p className="t-meta mt-2">
          Tracking: {SAVED_SCHOLARSHIP_STATUS_LABELS[r.status]}
          {r.status === "awarded" && r.awardAmountUsd !== null
            ? ` · Award recorded: ${formatUsd(r.awardAmountUsd)}`
            : ""}
          {r.notes ? ` · Notes: ${r.notes}` : ""}
        </p>
      </div>
      <div className="space-y-3">
        {s ? (
          <form action={onUpdate} className="space-y-3">
            <input type="hidden" name="id" value={r.id} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Status" htmlFor={`status-${r.id}`}>
                <Select id={`status-${r.id}`} name="status" defaultValue={r.status}>
                  {SAVED_SCHOLARSHIP_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {SAVED_SCHOLARSHIP_STATUS_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="My deadline" htmlFor={`due-${r.id}`}>
                <Input
                  id={`due-${r.id}`}
                  name="myDeadline"
                  type="date"
                  defaultValue={r.myDeadline ?? ""}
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
            <details className="text-sm" open={r.status === "awarded"}>
              <summary className="cursor-pointer font-semibold">Record an award</summary>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Field
                  label="Amount won (USD)"
                  htmlFor={`award-${r.id}`}
                  hint="Saved when status is Awarded"
                >
                  <Input
                    id={`award-${r.id}`}
                    name="awardAmountUsd"
                    inputMode="numeric"
                    maxLength={9}
                    defaultValue={r.awardAmountUsd?.toString() ?? ""}
                  />
                </Field>
                <Field label="Award note" htmlFor={`awardnote-${r.id}`}>
                  <Input
                    id={`awardnote-${r.id}`}
                    name="awardNote"
                    maxLength={500}
                    placeholder="e.g. paid over 2 years"
                    defaultValue={r.awardNote ?? ""}
                  />
                </Field>
              </div>
            </details>
            <SubmitButton size="sm" variant="secondary">
              Save changes<span className="sr-only"> to {title}</span>
            </SubmitButton>
          </form>
        ) : null}
        <form action={onRemove}>
          <input type="hidden" name="id" value={r.id} />
          <ConfirmSubmit message="Remove this scholarship from your list?" variant="ghost">
            Remove<span className="sr-only"> {title}</span>
          </ConfirmSubmit>
        </form>
      </div>
    </li>
  );
}
