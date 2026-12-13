import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import {
  admissionsCycles,
  applications,
  lawSchools,
  recommenders,
  recommendationTracking,
  userDeadlines,
} from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { letterRequirementText, lettersNeeded, type LetterRequirement } from "@/lib/letters";
import {
  humanize,
  LETTER_SCHOOL_LABELS,
  LETTER_SCHOOL_STATUSES,
  RECOMMENDATION_STATUSES,
  toneForStatus,
  type LetterSchoolStatus,
} from "@/lib/status";
import {
  assignRecommender,
  deleteRecommender,
  saveRecommender,
  setLetterSchoolStatus,
} from "@/server/actions/workspace";
import { verifiedLetterRequirements } from "@/server/letter-requirements";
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

async function onSave(fd: FormData) {
  "use server";
  backWith("/recommenders", await saveRecommender(toInput(fd)), "Recommender saved.");
}

async function onDelete(fd: FormData) {
  "use server";
  backWith("/recommenders", await deleteRecommender(str(fd, "id")), "Recommender removed.");
}

async function onLetterStatus(fd: FormData) {
  "use server";
  backWith(
    "/recommenders#by-school",
    await setLetterSchoolStatus({
      recommenderId: str(fd, "recommenderId"),
      applicationId: str(fd, "applicationId"),
      schoolStatus: str(fd, "schoolStatus") as LetterSchoolStatus,
    }),
    "Letter status updated.",
  );
}

async function onAssign(fd: FormData) {
  "use server";
  backWith(
    "/recommenders#by-school",
    await assignRecommender({
      recommenderId: str(fd, "recommenderId"),
      applicationId: str(fd, "applicationId"),
      assigned: str(fd, "assigned") !== "0",
    }),
    "Recommenders updated.",
  );
}

type SchoolApp = {
  id: string;
  lawSchoolId: string;
  cycleId: string;
  school: string;
  cycle: string;
};
type Assignment = { rec: string; app: string; school: string; schoolStatus: LetterSchoolStatus };

/** One school: what it publishes about letters, the next date, and each assigned letter. */
function SchoolLetters({
  app,
  requirement,
  next,
  assigned,
  recs,
  today,
}: Readonly<{
  app: SchoolApp;
  requirement: LetterRequirement | undefined;
  next: { date: string; title: string } | undefined;
  assigned: Assignment[];
  recs: Rec[];
  today: string;
}>) {
  const needed = lettersNeeded(requirement);
  const text = letterRequirementText(requirement);
  const unassigned = recs.filter((r) => !assigned.some((a) => a.rec === r.id));
  return (
    <li className="space-y-3 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-bold">
          <Link href={`/applications/${app.id}#recommendations`} className="hover:underline">
            {app.school}
          </Link>{" "}
          <span className="t-meta font-normal">{app.cycle.replace("-", "–")}</span>
        </h3>
        <span className="t-meta">
          {next ? (
            <>
              Next deadline:{" "}
              <span className="num text-fg font-semibold">
                {formatDateOnly(next.date, { short: true })}
              </span>{" "}
              ({relativeLabel(next.date, today)}, {next.title})
            </>
          ) : (
            <>
              No open deadline added.{" "}
              <Link href={`/applications/${app.id}#status`} className="link">
                Import or add one
              </Link>
            </>
          )}
        </span>
      </div>
      <p className="text-[0.9375rem]">
        <span className="font-semibold">School requirement: </span>
        {text ?? <span className="text-fg-muted">Not reported</span>}
        {requirement?.preferredRecommenders ? ` · ${requirement.preferredRecommenders}` : ""}
        {needed !== null ? (
          <span className="t-meta ml-2">
            {assigned.length} of {needed} assigned
          </span>
        ) : (
          <span className="t-meta ml-2">{assigned.length} assigned</span>
        )}
      </p>
      {assigned.length ? (
        <ul className="divide-border border-border divide-y border-y">
          {assigned.map((a) => {
            const r = recs.find((x) => x.id === a.rec);
            if (!r) return null;
            const label = `Letter status for ${r.name} at ${app.school}`;
            return (
              <li key={a.rec} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-semibold">{r.name}</span>{" "}
                  <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                </span>
                <form action={onLetterStatus} className="flex items-center gap-2">
                  <input type="hidden" name="recommenderId" value={r.id} />
                  <input type="hidden" name="applicationId" value={app.id} />
                  <Select
                    name="schoolStatus"
                    defaultValue={a.schoolStatus}
                    aria-label={label}
                    className="h-9 w-56 text-sm"
                  >
                    {LETTER_SCHOOL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {LETTER_SCHOOL_LABELS[st]}
                      </option>
                    ))}
                  </Select>
                  <SubmitButton variant="secondary" size="sm" pendingText="…">
                    Set<span className="sr-only"> {label}</span>
                  </SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
      ) : null}
      {unassigned.length ? (
        <form action={onAssign} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="applicationId" value={app.id} />
          <Select
            name="recommenderId"
            aria-label={`Assign a recommender to ${app.school}`}
            className="h-9 w-56 text-sm"
          >
            {unassigned.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
          <SubmitButton variant="ghost" size="sm" pendingText="…">
            Assign<span className="sr-only"> to {app.school}</span>
          </SubmitButton>
        </form>
      ) : null}
    </li>
  );
}

function RecForm({
  rec,
  action,
  cancelHref,
}: Readonly<{
  rec?: Rec;
  action: (fd: FormData) => Promise<void>;
  cancelHref?: string;
}>) {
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
function DateCell({ value, note }: Readonly<{ value: string | null; note?: React.ReactNode }>) {
  return value ? (
    <>
      <span className="num whitespace-nowrap">{formatDateOnly(value, { short: true })}</span>
      {note}
    </>
  ) : (
    <span className="text-fg-muted">Not set</span>
  );
}

function urgencyNoteClass(u: ReturnType<typeof urgency>): string {
  if (u === "past") return "text-danger font-semibold";
  if (u === "today" || u === "this_week") return "text-warning font-semibold";
  return "text-fg-muted";
}

function RecommenderRow({
  r,
  schools,
  today,
  isEditing,
}: Readonly<{
  r: Rec;
  schools: { app: string; school: string }[];
  today: string;
  isEditing: boolean;
}>) {
  const open = !DONE.has(r.status);
  const u = r.targetDate && open ? urgency(r.targetDate, today) : null;
  return (
    <tr className={cn("hover:bg-surface-muted", isEditing && "bg-primary-soft/40")}>
      <Td className="min-w-44">
        <span className="font-semibold">{r.name}</span>
        <span className="t-meta block">
          {[r.relationship, r.organization].filter(Boolean).join(" · ") || "No details"}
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
              <span className={cn("block text-xs", urgencyNoteClass(u))}>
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
}

export default async function RecommendersPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/recommenders");
  const today = todayIn();
  const { recs, assignments, apps, deadlines } = await withUserScope(user.id, async (tx) => ({
    recs: await tx.select().from(recommenders).orderBy(asc(recommenders.name)),
    assignments: await tx
      .select({
        rec: recommendationTracking.recommenderId,
        app: applications.id,
        school: lawSchools.name,
        schoolStatus: recommendationTracking.schoolStatus,
      })
      .from(recommendationTracking)
      .innerJoin(applications, eq(applications.id, recommendationTracking.applicationId))
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .orderBy(asc(lawSchools.name)),
    apps: await tx
      .select({
        id: applications.id,
        lawSchoolId: applications.lawSchoolId,
        cycleId: applications.cycleId,
        school: lawSchools.name,
        cycle: admissionsCycles.label,
      })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
      .orderBy(asc(lawSchools.name)),
    deadlines: await tx
      .select({
        app: userDeadlines.applicationId,
        date: userDeadlines.dueDate,
        title: userDeadlines.title,
      })
      .from(userDeadlines)
      .where(and(isNull(userDeadlines.completedAt), gte(userDeadlines.dueDate, today)))
      .orderBy(asc(userDeadlines.dueDate)),
  }));
  const requirements = await verifiedLetterRequirements(apps);
  const nextDeadline = (appId: string) => deadlines.find((d) => d.app === appId);
  const editing = sp.edit ? (recs.find((r) => r.id === sp.edit) ?? null) : null;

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
                {recs.map((r) => (
                  <RecommenderRow
                    key={r.id}
                    r={r}
                    schools={assignments.filter((a) => a.rec === r.id)}
                    today={today}
                    isEditing={editing?.id === r.id}
                  />
                ))}
              </tbody>
            </DataTable>
            <p className="t-meta">
              Assign a recommender to a school under &ldquo;Letters by school&rdquo; below or from
              that school&rsquo;s application record. Target and follow-up dates appear in your
              notifications and on the calendar.
            </p>
          </section>
        </>
      ) : (
        <EmptyState title="No recommenders yet">
          Add the people you plan to ask for letters with the form below. Then assign each one to
          the schools that will receive their letter from that school&rsquo;s application record.
        </EmptyState>
      )}

      {apps.length ? (
        <Panel
          id="by-school"
          title="Letters by school"
          description="Each school's published letter requirement (verified against the school's own site), your next deadline there, and where each assigned letter stands. LSAC assigns letters to schools; record what your LSAC account shows."
          flush
        >
          <ul className="divide-border divide-y">
            {apps.map((a) => (
              <SchoolLetters
                key={a.id}
                app={a}
                requirement={requirements.get(`${a.lawSchoolId}|${a.cycleId}`)}
                next={nextDeadline(a.id)}
                assigned={assignments.filter((x) => x.app === a.id)}
                recs={recs}
                today={today}
              />
            ))}
          </ul>
        </Panel>
      ) : null}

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
