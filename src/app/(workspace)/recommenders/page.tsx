import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { applications, lawSchools, recommenders, recommendationTracking } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize, RECOMMENDATION_STATUSES, toneForStatus } from "@/lib/status";
import { deleteRecommender, saveRecommender } from "@/server/actions/workspace";
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { StatGrid } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Recommenders" };
export const dynamic = "force-dynamic";

const STATUS_HELP: Record<string, string> = {
  planned: "You plan to ask",
  requested: "You asked",
  confirmed: "They agreed",
  submitted: "Submitted to LSAC CAS (as you confirmed)",
  complete: "Done",
};
const DONE = new Set(["submitted", "complete"]);

type Rec = typeof recommenders.$inferSelect;

// Module scope: inline server actions may only close over serializable values, not functions.
function toInput(fd: FormData) {
  return {
    id: str(fd, "id") || undefined,
    name: str(fd, "name"),
    relationship: str(fd, "relationship"),
    organization: str(fd, "organization"),
    email: str(fd, "email"),
    status: str(fd, "status") as (typeof RECOMMENDATION_STATUSES)[number],
    requestedOn: str(fd, "requestedOn"),
    targetDate: str(fd, "targetDate"),
    completedOn: str(fd, "completedOn"),
    followUpOn: str(fd, "followUpOn"),
    notes: str(fd, "notes"),
  };
}

function RecForm({
  rec,
  action,
  cancelHref,
}: {
  rec?: Rec;
  action: (fd: FormData) => Promise<void>;
  cancelHref?: string;
}) {
  const p = rec?.id ?? "new";
  return (
    <form action={action} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      {rec ? <input type="hidden" name="id" value={rec.id} /> : null}
      <Field label="Name" htmlFor={`name-${p}`} required>
        <Input
          id={`name-${p}`}
          name="name"
          defaultValue={rec?.name ?? ""}
          required
          maxLength={120}
          autoComplete="off"
        />
      </Field>
      <Field label="Relationship" htmlFor={`rel-${p}`}>
        <Input
          id={`rel-${p}`}
          name="relationship"
          defaultValue={rec?.relationship ?? ""}
          placeholder="Professor, supervisor…"
          maxLength={120}
        />
      </Field>
      <Field label="Organization" htmlFor={`org-${p}`}>
        <Input
          id={`org-${p}`}
          name="organization"
          defaultValue={rec?.organization ?? ""}
          maxLength={200}
        />
      </Field>
      <Field label="Email (optional)" htmlFor={`email-${p}`}>
        <Input
          id={`email-${p}`}
          name="email"
          type="email"
          defaultValue={rec?.email ?? ""}
          maxLength={254}
        />
      </Field>
      <Field label="Status" htmlFor={`status-${p}`} className="sm:col-span-2">
        <Select id={`status-${p}`} name="status" defaultValue={rec?.status ?? "planned"}>
          {RECOMMENDATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {humanize(s)} — {STATUS_HELP[s]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-x-5 gap-y-4 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Requested" htmlFor={`req-${p}`} hint="When you asked">
          <Input
            id={`req-${p}`}
            name="requestedOn"
            type="date"
            defaultValue={rec?.requestedOn ?? ""}
          />
        </Field>
        <Field label="Target" htmlFor={`tgt-${p}`} hint="When you need the letter">
          <Input
            id={`tgt-${p}`}
            name="targetDate"
            type="date"
            defaultValue={rec?.targetDate ?? ""}
          />
        </Field>
        <Field label="Follow up on" htmlFor={`fu-${p}`} hint="When to check in with them">
          <Input
            id={`fu-${p}`}
            name="followUpOn"
            type="date"
            defaultValue={rec?.followUpOn ?? ""}
          />
        </Field>
        <Field label="Completed" htmlFor={`done-${p}`} hint="When it was submitted">
          <Input
            id={`done-${p}`}
            name="completedOn"
            type="date"
            defaultValue={rec?.completedOn ?? ""}
          />
        </Field>
      </div>
      <Field label="Notes" htmlFor={`notes-${p}`} className="sm:col-span-2">
        <Textarea
          id={`notes-${p}`}
          name="notes"
          defaultValue={rec?.notes ?? ""}
          maxLength={5000}
          className="min-h-20"
          placeholder="What you sent them, what they will cover…"
        />
      </Field>
      <div className="border-border flex flex-wrap items-center gap-4 border-t pt-4 sm:col-span-2">
        <SubmitButton variant={rec ? "secondary" : "primary"}>
          {rec ? "Save changes" : "Add recommender"}
        </SubmitButton>
        {cancelHref ? (
          <Link href={cancelHref} className="link text-sm font-semibold">
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** A date cell: the date, or a dash in words for screen readers. */
function DateCell({ value, note }: { value: string | null; note?: React.ReactNode }) {
  return value ? (
    <>
      <span className="num whitespace-nowrap">{formatDateOnly(value, { short: true })}</span>
      {note}
    </>
  ) : (
    <span className="text-fg-muted">Not set</span>
  );
}

export default async function RecommendersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/recommenders");
  const today = todayIn();
  const { recs, assignments } = await withUserScope(user.id, async (tx) => ({
    recs: await tx.select().from(recommenders).orderBy(asc(recommenders.name)),
    assignments: await tx
      .select({
        rec: recommendationTracking.recommenderId,
        app: applications.id,
        school: lawSchools.name,
      })
      .from(recommendationTracking)
      .innerJoin(applications, eq(applications.id, recommendationTracking.applicationId))
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .orderBy(asc(lawSchools.name)),
  }));
  const editing = sp.edit ? (recs.find((r) => r.id === sp.edit) ?? null) : null;

  async function onSave(fd: FormData) {
    "use server";
    backWith("/recommenders", await saveRecommender(toInput(fd)), "Recommender saved.");
  }
  async function onDelete(fd: FormData) {
    "use server";
    backWith("/recommenders", await deleteRecommender(str(fd, "id")), "Recommender removed.");
  }

  const count = (s: string) => recs.filter((r) => r.status === s).length;

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Applications"
        title="Recommenders"
        description="A private planning tracker for your letters of recommendation. PreLaw Advisor is not connected to LSAC and cannot see whether a letter has arrived, so update each status yourself."
      />
      <FlashMessage sp={sp} />

      {editing ? (
        <Panel
          id="edit"
          title={`Edit ${editing.name}`}
          description="Changes are saved to your private tracker only."
          className="ring-primary/30 ring-2"
        >
          <RecForm rec={editing} action={onSave} cancelHref="/recommenders" />
        </Panel>
      ) : null}

      {recs.length ? (
        <>
          <StatGrid
            items={RECOMMENDATION_STATUSES.map((s) => ({ label: humanize(s), value: count(s) }))}
          />
          <section aria-labelledby="recs-h" className="space-y-3">
            <h2 id="recs-h" className="t-h3">
              Your recommenders
            </h2>
            <DataTable
              caption="Your recommenders"
              captionHidden
              className="rounded-lg border [&_table]:min-w-[48rem]"
            >
              <thead>
                <tr>
                  <Th>Recommender</Th>
                  <Th>Status</Th>
                  <Th>Requested</Th>
                  <Th>Target</Th>
                  <Th>Follow up</Th>
                  <Th>Completed</Th>
                  <Th>Assigned schools</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {recs.map((r) => {
                  const schools = assignments.filter((a) => a.rec === r.id);
                  const open = !DONE.has(r.status);
                  const u = r.targetDate && open ? urgency(r.targetDate, today) : null;
                  return (
                    <tr
                      key={r.id}
                      className={cn(
                        "hover:bg-surface-muted",
                        editing?.id === r.id && "bg-primary-soft/40",
                      )}
                    >
                      <Td className="min-w-44">
                        <span className="font-semibold">{r.name}</span>
                        <span className="t-meta block">
                          {[r.relationship, r.organization].filter(Boolean).join(" · ") ||
                            "No details"}
                        </span>
                        {r.email ? (
                          <a href={`mailto:${r.email}`} className="link block text-xs">
                            {r.email}
                          </a>
                        ) : null}
                      </Td>
                      <Td>
                        <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                        <span className="t-meta mt-1 block">{STATUS_HELP[r.status]}</span>
                      </Td>
                      <Td>
                        <DateCell value={r.requestedOn} />
                      </Td>
                      <Td>
                        <DateCell
                          value={r.targetDate}
                          note={
                            u ? (
                              <span
                                className={cn(
                                  "block text-xs",
                                  u === "past"
                                    ? "text-danger font-semibold"
                                    : u === "today" || u === "this_week"
                                      ? "text-warning font-semibold"
                                      : "text-fg-muted",
                                )}
                              >
                                {u === "past" ? "Past target · " : ""}
                                {relativeLabel(r.targetDate!, today)}
                              </span>
                            ) : null
                          }
                        />
                      </Td>
                      <Td>
                        <DateCell
                          value={open ? r.followUpOn : null}
                          note={
                            open && r.followUpOn && r.followUpOn <= today ? (
                              <span className="text-warning block text-xs font-semibold">
                                {r.followUpOn === today ? "Today" : "Due"}
                              </span>
                            ) : null
                          }
                        />
                      </Td>
                      <Td>
                        <DateCell value={r.completedOn} />
                      </Td>
                      <Td className="min-w-40">
                        {schools.length ? (
                          <ul className="space-y-0.5">
                            {schools.map((s) => (
                              <li key={s.app}>
                                <Link
                                  href={`/applications/${s.app}`}
                                  className="hover:text-primary hover:underline"
                                >
                                  {s.school}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-fg-muted">None yet</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/recommenders?edit=${r.id}#edit`}
                            className="text-primary rounded px-2 py-1 text-sm font-semibold hover:underline"
                          >
                            Edit<span className="sr-only"> {r.name}</span>
                          </Link>
                          <form action={onDelete}>
                            <input type="hidden" name="id" value={r.id} />
                            <button
                              type="submit"
                              className="text-fg-muted hover:text-danger hover:bg-danger-soft rounded p-1.5"
                              aria-label={`Delete ${r.name}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </form>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            <p className="t-meta">
              Assign a recommender to a school from that school&rsquo;s application record.
              Follow-up dates also appear in your notifications.
            </p>
          </section>
        </>
      ) : (
        <EmptyState title="No recommenders yet">
          Add the people you plan to ask for letters with the form below. Then assign each one to
          the schools that will receive their letter from that school&rsquo;s application record.
        </EmptyState>
      )}

      <Panel
        id="add-recommender"
        title="Add a recommender"
        description="Fields marked with an asterisk are required."
      >
        <RecForm action={onSave} />
      </Panel>
    </div>
  );
}
