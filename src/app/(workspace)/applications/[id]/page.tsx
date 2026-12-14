import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { z } from "zod";
import {
  admissionsCycles,
  admissionsDecisions,
  applicationChecklistItems,
  applications,
  applicationStatusHistory,
  essaySchoolLinks,
  lawSchools,
  recommenders,
  recommendationTracking,
  userDeadlines,
  userDocuments,
  userEssays,
  userNotes,
  userScholarshipOffers,
} from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import {
  APPLICATION_STATUSES,
  CHECKLIST_STATUSES,
  checklistProgress,
  humanize,
  LETTER_SCHOOL_LABELS,
  LETTER_SCHOOL_STATUSES,
  type LetterSchoolStatus,
  toneForStatus,
  type ChecklistStatus,
} from "@/lib/status";
import {
  addChecklistItem,
  addScholarshipOffer,
  deleteApplication,
  deleteChecklistItem,
  deleteScholarshipOffer,
  regenerateChecklist,
  saveDecision,
  setChecklistStatus,
  updateApplication,
} from "@/server/actions/applications";
import {
  addNote,
  assignRecommender,
  deleteNote,
  importOfficialDeadlines,
  setEssayApplicationLink,
  setLetterSchoolStatus,
} from "@/server/actions/workspace";
import { verifiedLetterRequirements } from "@/server/letter-requirements";
import { letterRequirementText } from "@/lib/letters";
import { backWith, bool, str } from "@/server/forms";
import { fmt } from "@/components/data/value";
import { Badge } from "@/components/ui/badge";
import { CompletionMark, Panel, ProgressBar, type Completion } from "@/components/ui/panel";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "Application workspace" };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

type SummaryRow = { label: string; href: string; state: Completion; detail: string };

/** Flash message after importing official deadlines ("" on failure). */
function importDeadlinesMessage(res: Awaited<ReturnType<typeof importOfficialDeadlines>>): string {
  if (!res.ok) return "";
  return res.data.added
    ? `${res.data.added} official deadline(s) added to your calendar.`
    : "No verified official deadlines are available to import yet.";
}

/** Completion mark for one checklist item. */
function checklistMark(status: string): Completion {
  if (status === "complete" || status === "submitted") return "complete";
  return status === "not_started" ? "empty" : "started";
}

/** "empty" with no records, "complete" when every record is done, else "started". */
function allDoneCompletion<T>(rows: T[], isDone: (row: T) => boolean): Completion {
  if (!rows.length) return "empty";
  return rows.every(isDone) ? "complete" : "started";
}

function checklistCompletion(progress: ReturnType<typeof checklistProgress>): Completion {
  if (progress.label === "Complete") return "complete";
  return progress.done > 0 ? "started" : "empty";
}

/** The four-part summary strip at the top of an application. */
function buildSummary({
  progress,
  linkedEssays,
  assignedRecs,
  deadlines,
}: {
  progress: ReturnType<typeof checklistProgress>;
  linkedEssays: { status: string }[];
  assignedRecs: { status: string }[];
  deadlines: { dueDate: string }[];
}): SummaryRow[] {
  return [
    {
      label: "Checklist",
      href: "#checklist",
      state: checklistCompletion(progress),
      detail: progress.applicable
        ? `${progress.done} of ${progress.applicable} done`
        : "No items yet",
    },
    {
      label: "Essays",
      href: "#essays",
      state: allDoneCompletion(linkedEssays, (e) => e.status === "final"),
      detail: linkedEssays.length
        ? `${linkedEssays.length} linked, ${linkedEssays.filter((e) => e.status === "final").length} final`
        : "None linked",
    },
    {
      label: "Recommendations",
      href: "#recommendations",
      state: allDoneCompletion(
        assignedRecs,
        (r) => r.status === "submitted" || r.status === "complete",
      ),
      detail: assignedRecs.length ? `${assignedRecs.length} assigned` : "None assigned",
    },
    {
      label: "Deadlines",
      href: "#status",
      state: deadlines.length ? "complete" : "empty",
      detail: deadlines.length
        ? `Next ${formatDateOnly(deadlines[0]!.dueDate, { short: true })}`
        : "None added",
    },
  ];
}

const trackLabel = (track: string) => (track === "part_time" ? "Part-time" : "Full-time");

/** "4 of 6", or a dash when no checklist item applies. */
function progressCount(p: { done: number; applicable: number }): string {
  return p.applicable ? `${p.done} of ${p.applicable}` : "—";
}

export default async function ApplicationPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const path = `/applications/${id}`;
  const user = await requireUser(path);
  const data = await withUserScope(user.id, async (tx) => {
    const app = (
      await tx
        .select({
          a: applications,
          school: { name: lawSchools.name, slug: lawSchools.slug },
          cycle: admissionsCycles.label,
        })
        .from(applications)
        .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
        .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
        .where(eq(applications.id, id))
        .limit(1)
    )[0];
    if (!app) return null;
    const [
      items,
      history,
      essays,
      links,
      recs,
      assigned,
      deadlines,
      decision,
      offers,
      notes,
      docs,
    ] = await Promise.all([
      tx
        .select()
        .from(applicationChecklistItems)
        .where(eq(applicationChecklistItems.applicationId, id))
        .orderBy(
          asc(applicationChecklistItems.sortOrder),
          asc(applicationChecklistItems.createdAt),
        ),
      tx
        .select()
        .from(applicationStatusHistory)
        .where(eq(applicationStatusHistory.applicationId, id))
        .orderBy(desc(applicationStatusHistory.changedAt)),
      tx
        .select({
          id: userEssays.id,
          title: userEssays.title,
          status: userEssays.status,
          kind: userEssays.kind,
        })
        .from(userEssays)
        .orderBy(asc(userEssays.title)),
      tx.select().from(essaySchoolLinks).where(eq(essaySchoolLinks.applicationId, id)),
      tx.select().from(recommenders).orderBy(asc(recommenders.name)),
      tx.select().from(recommendationTracking).where(eq(recommendationTracking.applicationId, id)),
      tx
        .select()
        .from(userDeadlines)
        .where(eq(userDeadlines.applicationId, id))
        .orderBy(asc(userDeadlines.dueDate)),
      tx
        .select()
        .from(admissionsDecisions)
        .where(eq(admissionsDecisions.applicationId, id))
        .limit(1),
      tx.select().from(userScholarshipOffers).where(eq(userScholarshipOffers.applicationId, id)),
      tx
        .select()
        .from(userNotes)
        .where(eq(userNotes.applicationId, id))
        .orderBy(desc(userNotes.createdAt)),
      tx
        .select({ id: userDocuments.id, title: userDocuments.title, kind: userDocuments.kind })
        .from(userDocuments)
        .where(eq(userDocuments.applicationId, id)),
    ]);
    return {
      ...app,
      items,
      history,
      essays,
      links,
      recs,
      assigned,
      deadlines,
      decision: decision[0] ?? null,
      offers,
      notes,
      docs,
    };
  });
  if (!data) notFound();
  const { a } = data;
  const letterRule = (
    await verifiedLetterRequirements([{ lawSchoolId: a.lawSchoolId, cycleId: a.cycleId }])
  ).get(`${a.lawSchoolId}|${a.cycleId}`);
  const progress = checklistProgress(data.items.map((i) => i.status as ChecklistStatus));

  async function onUpdate(fd: FormData) {
    "use server";
    const res = await updateApplication({
      id,
      status: str(fd, "status") as (typeof APPLICATION_STATUSES)[number],
      earlyDecision: bool(fd, "earlyDecision"),
      submittedOn: str(fd, "submittedOn"),
      completedOn: str(fd, "completedOn"),
      applicationFee: str(fd, "applicationFee"),
      feeWaived: bool(fd, "feeWaived"),
      feePaid: bool(fd, "feePaid"),
      notes: str(fd, "notes"),
    });
    backWith(path, res, "Application updated.");
  }
  async function onItemStatus(fd: FormData) {
    "use server";
    backWith(
      path,
      await setChecklistStatus({
        id: str(fd, "itemId"),
        status: str(fd, "status") as ChecklistStatus,
      }),
      "Checklist updated.",
    );
  }
  async function onAddItem(fd: FormData) {
    "use server";
    backWith(
      path,
      await addChecklistItem({
        applicationId: id,
        title: str(fd, "title"),
        description: str(fd, "description"),
        dueDate: str(fd, "dueDate"),
      }),
      "Item added.",
    );
  }
  async function onDeleteItem(fd: FormData) {
    "use server";
    backWith(path, await deleteChecklistItem(str(fd, "itemId")), "Item removed.");
  }
  async function onRegenerate() {
    "use server";
    const res = await regenerateChecklist(id);
    backWith(path, res, res.ok ? `${res.data.added} new verified requirement item(s) added.` : "");
  }
  async function onEssayLink(fd: FormData) {
    "use server";
    backWith(
      path,
      await setEssayApplicationLink({
        essayId: str(fd, "essayId"),
        applicationId: id,
        link: str(fd, "link") === "1",
      }),
      "Essays updated.",
    );
  }
  async function onAssign(fd: FormData) {
    "use server";
    backWith(
      path,
      await assignRecommender({
        recommenderId: str(fd, "recommenderId"),
        applicationId: id,
        assigned: str(fd, "assigned") === "1",
      }),
      "Recommenders updated.",
    );
  }
  async function onLetterStatus(fd: FormData) {
    "use server";
    backWith(
      `${path}#recommendations`,
      await setLetterSchoolStatus({
        recommenderId: str(fd, "recommenderId"),
        applicationId: id,
        schoolStatus: str(fd, "schoolStatus") as LetterSchoolStatus,
      }),
      "Letter status updated.",
    );
  }
  async function onImportDeadlines() {
    "use server";
    const res = await importOfficialDeadlines(id);
    backWith(path, res, importDeadlinesMessage(res));
  }
  async function onDecision(fd: FormData) {
    "use server";
    const res = await saveDecision({
      applicationId: id,
      outcome: str(fd, "outcome") as "admitted",
      decisionDate: str(fd, "decisionDate"),
      depositDeadline: str(fd, "depositDeadline"),
      depositAmount: str(fd, "depositAmount"),
      depositPaid: bool(fd, "depositPaid"),
      depositPaidOn: str(fd, "depositPaidOn"),
      secondDepositDeadline: str(fd, "secondDepositDeadline"),
      secondDepositAmount: str(fd, "secondDepositAmount"),
      secondDepositPaid: bool(fd, "secondDepositPaid"),
      secondDepositPaidOn: str(fd, "secondDepositPaidOn"),
      withdrawalDate: str(fd, "withdrawalDate"),
      notes: str(fd, "decisionNotes"),
    });
    backWith(path, res, "Decision saved.");
  }
  async function onOffer(fd: FormData) {
    "use server";
    const res = await addScholarshipOffer({
      applicationId: id,
      name: str(fd, "name"),
      type: str(fd, "type") as "merit",
      annualAmount: str(fd, "annualAmount"),
      years: str(fd, "years") || "3",
      isConditional: bool(fd, "isConditional"),
      conditionDetails: str(fd, "conditionDetails"),
      renewalConditions: str(fd, "renewalConditions"),
      offeredOn: str(fd, "offeredOn"),
      notes: str(fd, "offerNotes"),
    });
    backWith(path, res, "Scholarship offer recorded.");
  }
  async function onDeleteOffer(fd: FormData) {
    "use server";
    backWith(path, await deleteScholarshipOffer(str(fd, "offerId")), "Offer removed.");
  }
  async function onNote(fd: FormData) {
    "use server";
    backWith(path, await addNote({ applicationId: id, body: str(fd, "body") }), "Note added.");
  }
  async function onDeleteNote(fd: FormData) {
    "use server";
    backWith(path, await deleteNote(str(fd, "noteId")), "Note removed.");
  }
  async function onDelete() {
    "use server";
    const res = await deleteApplication(id);
    if (res.ok) redirect("/applications?ok=Application%20deleted.");
    backWith(path, res);
  }

  const linked = new Set(data.links.map((l) => l.essayId));
  const assignedIds = new Set(data.assigned.map((x) => x.recommenderId));
  const d = data.decision;
  const linkedEssays = data.essays.filter((e) => linked.has(e.id));
  const assignedRecs = data.recs.filter((r) => assignedIds.has(r.id));
  const requirementItems = data.items.filter((i) => i.source === "requirement").length;
  const summary = buildSummary({
    progress,
    linkedEssays,
    assignedRecs,
    deadlines: data.deadlines,
  });

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="t-meta">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/applications" className="hover:underline">
              My Applications
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-fg font-semibold">
            {data.school.name}
          </li>
        </ol>
      </nav>

      <header className="border-border grid gap-6 border-b pb-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-end">
        <div className="min-w-0">
          <p className="t-eyebrow text-primary text-[0.6875rem]">
            Application · {data.cycle.replace("-", "–")} cycle
          </p>
          <h1 className="t-h2 mt-1.5">{data.school.name}</h1>
          <p className="text-fg-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]">
            <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
            <span>{trackLabel(a.track)} J.D.</span>
            {a.earlyDecision ? <span>Early Decision</span> : null}
            <Link href={`/schools/${data.school.slug}`} className="link">
              School profile
            </Link>
            <Link
              href={`/schools/${data.school.slug}?tab=requirements&cycle=${data.cycle}`}
              className="link"
            >
              Official requirements
            </Link>
          </p>
        </div>
        <div>
          <p className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">{progress.label}</span>
            <span className="num text-fg-muted">{progressCount(progress)}</span>
          </p>
          <ProgressBar
            className="mt-2"
            value={progress.percent}
            label="Checklist completion"
            tone={progress.label === "Complete" ? "success" : "primary"}
          />
          <p className="t-meta mt-2">
            Tracking only. Submit through LSAC or the school; PreLaw Advisor submits nothing.
          </p>
        </div>
      </header>
      <FlashMessage sp={sp} />

      <ul className="border-border grid overflow-hidden rounded-lg border sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((x) => (
          <li
            key={x.label}
            className="border-border border-b last:border-b-0 sm:border-r xl:border-b-0 xl:last:border-r-0"
          >
            <a
              href={x.href}
              className="group hover:bg-surface-muted flex items-center gap-3 px-4 py-3"
            >
              <CompletionMark state={x.state} />
              <span className="min-w-0">
                <span className="group-hover:text-primary block font-semibold">{x.label}</span>
                <span className="t-meta block">{x.detail}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>

      <Panel
        id="status"
        title="Status & deadlines"
        description="Your own record of where this application stands. Statuses are editable at any time."
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form action={onUpdate} className="space-y-4">
            <Field label="Application status" htmlFor="status-select" required>
              <Select id="status-select" name="status" defaultValue={a.status}>
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
            </Field>
            <Checkbox
              name="earlyDecision"
              label="Early Decision"
              defaultChecked={a.earlyDecision}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Submitted on" htmlFor="submittedOn">
                <Input
                  id="submittedOn"
                  name="submittedOn"
                  type="date"
                  defaultValue={a.submittedOn ?? ""}
                />
              </Field>
              <Field label="Complete on" htmlFor="completedOn">
                <Input
                  id="completedOn"
                  name="completedOn"
                  type="date"
                  defaultValue={a.completedOn ?? ""}
                />
              </Field>
            </div>
            <Field label="Application fee ($)" htmlFor="applicationFee">
              <Input
                id="applicationFee"
                name="applicationFee"
                type="number"
                min={0}
                step="1"
                defaultValue={a.applicationFee ?? ""}
              />
            </Field>
            <div className="flex flex-wrap gap-5">
              <Checkbox name="feeWaived" label="Fee waived" defaultChecked={a.feeWaived} />
              <Checkbox name="feePaid" label="Fee paid" defaultChecked={a.feePaid} />
            </div>
            <Field label="Notes" htmlFor="notes">
              <Textarea id="notes" name="notes" defaultValue={a.notes ?? ""} maxLength={10000} />
            </Field>
            <SubmitButton>Save</SubmitButton>
            {data.history.length ? (
              <details className="text-fg-muted text-sm">
                <summary className="cursor-pointer font-semibold">
                  Status history ({data.history.length})
                </summary>
                <ol className="border-border mt-2 space-y-1 border-l pl-3">
                  {data.history.map((h) => (
                    <li key={h.id}>
                      <span className="num">
                        {new Date(h.changedAt).toLocaleDateString("en-US")}
                      </span>
                      : {h.fromStatus ? `${humanize(h.fromStatus)} → ` : ""}
                      {humanize(h.toStatus)}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </form>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold">Deadlines</h3>
              <form action={onImportDeadlines}>
                <SubmitButton variant="secondary" size="sm" pendingText="Importing…">
                  Import official deadlines
                </SubmitButton>
              </form>
            </div>
            {data.deadlines.length ? (
              <ul className="divide-border border-border mt-3 divide-y border-y text-[0.9375rem]">
                {data.deadlines.map((x) => (
                  <li key={x.id} className="flex items-baseline justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      {x.title}{" "}
                      {x.source === "official" ? (
                        <Badge className="ml-1" tone="info">
                          Official
                        </Badge>
                      ) : null}
                    </span>
                    <span className="num shrink-0 font-semibold">
                      {formatDateOnly(x.dueDate, { short: true })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted mt-3 text-[0.9375rem]">
                No deadlines yet. Import verified official deadlines or add your own on the{" "}
                <Link href="/deadlines" className="link">
                  Deadlines
                </Link>{" "}
                page.
              </p>
            )}
            {data.docs.length ? (
              <>
                <h3 className="mt-6 font-bold">Linked documents</h3>
                <ul className="divide-border border-border mt-3 divide-y border-y text-[0.9375rem]">
                  {data.docs.map((x) => (
                    <li key={x.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <Link href="/documents" className="hover:text-primary hover:underline">
                        {x.title}
                      </Link>
                      <span className="t-meta">{humanize(x.kind)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel
        id="checklist"
        title="Application checklist"
        description={`${requirementItems} item${requirementItems === 1 ? "" : "s"} from requirements verified against official sources; add your own at any time.`}
        action={
          <form action={onRegenerate}>
            <SubmitButton variant="secondary" size="sm" pendingText="Checking…">
              Refresh from requirements
            </SubmitButton>
          </form>
        }
        flush
      >
        {data.items.length ? (
          <ul className="divide-border divide-y">
            {data.items.map((i) => {
              const mark = checklistMark(i.status);
              return (
                <li
                  key={i.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6"
                >
                  {i.status === "not_applicable" ? (
                    <span className="text-fg-muted inline-flex h-5 w-5 shrink-0 items-center justify-center text-xs font-bold">
                      N/A
                    </span>
                  ) : (
                    <CompletionMark state={mark} />
                  )}
                  <div className="min-w-0 flex-1 basis-60">
                    <p
                      className={`font-semibold ${i.status === "not_applicable" ? "text-fg-muted line-through" : ""}`}
                    >
                      {i.title}
                    </p>
                    <p className="t-meta">
                      {i.source === "requirement" ? "From verified requirements" : "Your item"}
                      {i.dueDate ? ` · due ${formatDateOnly(i.dueDate, { short: true })}` : ""}
                      {i.description ? ` · ${i.description}` : ""}
                    </p>
                  </div>
                  <form action={onItemStatus} className="flex items-center gap-2">
                    <input type="hidden" name="itemId" value={i.id} />
                    <label className="sr-only" htmlFor={`st-${i.id}`}>
                      Status of {i.title}
                    </label>
                    <Select
                      id={`st-${i.id}`}
                      name="status"
                      defaultValue={i.status}
                      className="h-9 w-48 text-sm"
                    >
                      {CHECKLIST_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {humanize(s)}
                        </option>
                      ))}
                    </Select>
                    <SubmitButton variant="secondary" size="sm" pendingText="…">
                      Set
                    </SubmitButton>
                  </form>
                  {i.source === "custom" ? (
                    <form action={onDeleteItem}>
                      <input type="hidden" name="itemId" value={i.id} />
                      <button
                        type="submit"
                        className="text-fg-muted hover:text-danger rounded-full p-1.5"
                        aria-label={`Delete ${i.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
            No checklist items yet. Use &ldquo;Refresh from requirements&rdquo; once the
            school&rsquo;s requirements are verified, or add your own below.
          </p>
        )}
        <form
          action={onAddItem}
          className="border-border bg-surface-muted grid gap-3 rounded-b-lg border-t px-5 py-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end sm:px-6"
        >
          <Field label="Add your own item" htmlFor="title">
            <Input
              id="title"
              name="title"
              placeholder="e.g. Ask Prof. Lee to review my résumé"
              maxLength={200}
              required
            />
          </Field>
          <Field label="Due date" htmlFor="dueDate">
            <Input id="dueDate" name="dueDate" type="date" />
          </Field>
          <SubmitButton variant="secondary">Add</SubmitButton>
        </form>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          id="essays"
          title="Essays"
          description="Link essays from your essay workspace; one essay can serve several schools."
          flush
        >
          {data.essays.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {data.essays.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/essays/${e.id}`}
                      className="hover:text-primary font-semibold hover:underline"
                    >
                      {e.title}
                    </Link>
                    <span className="mt-0.5 flex items-center gap-2">
                      <Badge tone={toneForStatus(e.status)}>{humanize(e.status)}</Badge>
                      {linked.has(e.id) ? (
                        <span className="t-meta">Used for this school</span>
                      ) : null}
                    </span>
                  </span>
                  <form action={onEssayLink}>
                    <input type="hidden" name="essayId" value={e.id} />
                    <input type="hidden" name="link" value={linked.has(e.id) ? "0" : "1"} />
                    <SubmitButton
                      variant={linked.has(e.id) ? "ghost" : "secondary"}
                      size="sm"
                      pendingText="…"
                    >
                      {linked.has(e.id) ? "Unlink" : "Use for this school"}
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
              <Link href="/essays" className="link">
                Create an essay
              </Link>{" "}
              to link it here.
            </p>
          )}
        </Panel>

        <Panel
          id="recommendations"
          title="Recommendations"
          description="Private tracker. PreLaw Advisor has no connection to LSAC and cannot see letter status there."
          flush
        >
          <p className="border-border border-b px-5 py-3 text-[0.9375rem] sm:px-6">
            <span className="font-semibold">School requirement: </span>
            {letterRequirementText(letterRule) ?? (
              <span className="text-fg-muted">Not reported</span>
            )}
            {letterRule?.preferredRecommenders ? ` · ${letterRule.preferredRecommenders}` : ""}
          </p>
          {data.recs.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {data.recs.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
                >
                  <span className="min-w-0">
                    <span className="font-semibold">{r.name}</span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                      {assignedIds.has(r.id) ? <span className="t-meta">Assigned</span> : null}
                    </span>
                  </span>
                  {assignedIds.has(r.id) ? (
                    <form action={onLetterStatus} className="flex items-center gap-2">
                      <input type="hidden" name="recommenderId" value={r.id} />
                      <label className="sr-only" htmlFor={`ls-${r.id}`}>
                        Letter status for {r.name} at this school
                      </label>
                      <Select
                        id={`ls-${r.id}`}
                        name="schoolStatus"
                        defaultValue={
                          data.assigned.find((x) => x.recommenderId === r.id)?.schoolStatus
                        }
                        className="h-9 w-52 text-sm"
                      >
                        {LETTER_SCHOOL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {LETTER_SCHOOL_LABELS[st]}
                          </option>
                        ))}
                      </Select>
                      <SubmitButton variant="secondary" size="sm" pendingText="…">
                        Set<span className="sr-only"> letter status for {r.name}</span>
                      </SubmitButton>
                    </form>
                  ) : null}
                  <form action={onAssign}>
                    <input type="hidden" name="recommenderId" value={r.id} />
                    <input
                      type="hidden"
                      name="assigned"
                      value={assignedIds.has(r.id) ? "0" : "1"}
                    />
                    <SubmitButton
                      variant={assignedIds.has(r.id) ? "ghost" : "secondary"}
                      size="sm"
                      pendingText="…"
                    >
                      {assignedIds.has(r.id) ? "Unassign" : "Assign to this school"}
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
              <Link href="/recommenders" className="link">
                Add recommenders
              </Link>{" "}
              to assign letters.
            </p>
          )}
        </Panel>
      </div>

      <Panel
        id="decision"
        title="Decision & scholarships"
        description="Record the school's decision and any award exactly as written in its letter."
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <form action={onDecision} className="space-y-4">
            <h3 className="font-bold">Decision</h3>
            <Field label="Outcome" htmlFor="outcome" required>
              <Select id="outcome" name="outcome" defaultValue={d?.outcome ?? ""} required>
                <option value="" disabled>
                  Select an outcome
                </option>
                {["admitted", "rejected", "waitlisted", "deferred", "held", "withdrawn"].map(
                  (o) => (
                    <option key={o} value={o}>
                      {humanize(o)}
                    </option>
                  ),
                )}
              </Select>
            </Field>
            <Field label="Decision date" htmlFor="decisionDate">
              <Input
                id="decisionDate"
                name="decisionDate"
                type="date"
                defaultValue={d?.decisionDate ?? ""}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Deposit due" htmlFor="depositDeadline">
                <Input
                  id="depositDeadline"
                  name="depositDeadline"
                  type="date"
                  defaultValue={d?.depositDeadline ?? ""}
                />
              </Field>
              <Field label="Deposit ($)" htmlFor="depositAmount">
                <Input
                  id="depositAmount"
                  name="depositAmount"
                  type="number"
                  min={0}
                  defaultValue={d?.depositAmount ?? ""}
                />
              </Field>
              <Field label="2nd deposit due" htmlFor="secondDepositDeadline">
                <Input
                  id="secondDepositDeadline"
                  name="secondDepositDeadline"
                  type="date"
                  defaultValue={d?.secondDepositDeadline ?? ""}
                />
              </Field>
              <Field label="2nd deposit ($)" htmlFor="secondDepositAmount">
                <Input
                  id="secondDepositAmount"
                  name="secondDepositAmount"
                  type="number"
                  min={0}
                  defaultValue={d?.secondDepositAmount ?? ""}
                />
              </Field>
            </div>
            <Checkbox
              name="depositPaid"
              label="Deposit paid"
              defaultChecked={d?.depositPaid ?? false}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paid on" htmlFor="depositPaidOn">
                <Input
                  id="depositPaidOn"
                  name="depositPaidOn"
                  type="date"
                  defaultValue={d?.depositPaidOn ?? ""}
                />
              </Field>
            </div>
            <Checkbox
              name="secondDepositPaid"
              label="2nd deposit paid"
              defaultChecked={d?.secondDepositPaid ?? false}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="2nd paid on" htmlFor="secondDepositPaidOn">
                <Input
                  id="secondDepositPaidOn"
                  name="secondDepositPaidOn"
                  type="date"
                  defaultValue={d?.secondDepositPaidOn ?? ""}
                />
              </Field>
              <Field label="Withdrew on" htmlFor="withdrawalDate">
                <Input
                  id="withdrawalDate"
                  name="withdrawalDate"
                  type="date"
                  defaultValue={d?.withdrawalDate ?? ""}
                />
              </Field>
            </div>
            <Field label="Private notes" htmlFor="decisionNotes">
              <Textarea
                id="decisionNotes"
                name="decisionNotes"
                defaultValue={d?.notes ?? ""}
                maxLength={5000}
              />
            </Field>
            <SubmitButton variant="secondary">Save decision</SubmitButton>
          </form>

          <div className="min-w-0 space-y-4">
            <h3 className="font-bold">Scholarship offers</h3>
            {data.offers.length ? (
              <ul className="divide-border border-border divide-y border-y text-[0.9375rem]">
                {data.offers.map((o) => (
                  <li key={o.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-semibold">
                        {o.name || humanize(o.type)}: {fmt.usd(o.annualAmount)}/yr × {o.years}
                      </p>
                      {o.isConditional ? (
                        <p className="text-warning text-sm">
                          Conditional{o.conditionDetails ? `: ${o.conditionDetails}` : ""}
                        </p>
                      ) : null}
                      {o.renewalConditions ? (
                        <p className="t-meta">Renewal: {o.renewalConditions}</p>
                      ) : null}
                    </div>
                    <form action={onDeleteOffer}>
                      <input type="hidden" name="offerId" value={o.id} />
                      <button
                        type="submit"
                        className="text-fg-muted hover:text-danger rounded-full p-1.5"
                        aria-label="Delete offer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-[0.9375rem]">No offers recorded.</p>
            )}
            <form
              action={onOffer}
              className="bg-surface-muted border-border space-y-4 rounded-lg border p-4"
            >
              <Field label="Name (optional)" htmlFor="oname">
                <Input id="oname" name="name" maxLength={200} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Type" htmlFor="type">
                  <Select id="type" name="type">
                    {["merit", "need_based", "named", "conditional_merit", "other"].map((t) => (
                      <option key={t} value={t}>
                        {humanize(t)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Per year ($)" htmlFor="annualAmount" required>
                  <Input id="annualAmount" name="annualAmount" type="number" min={0} required />
                </Field>
                <Field label="Years" htmlFor="years">
                  <Input id="years" name="years" type="number" min={1} max={6} defaultValue={3} />
                </Field>
                <Field label="Offered on" htmlFor="offeredOn">
                  <Input id="offeredOn" name="offeredOn" type="date" />
                </Field>
              </div>
              <Checkbox name="isConditional" label="Conditional (can be reduced or eliminated)" />
              <Field label="Conditions (from the letter)" htmlFor="conditionDetails">
                <Textarea
                  id="conditionDetails"
                  name="conditionDetails"
                  maxLength={2000}
                  className="min-h-12"
                />
              </Field>
              <Field label="Renewal terms" htmlFor="renewalConditions">
                <Input id="renewalConditions" name="renewalConditions" maxLength={2000} />
              </Field>
              <SubmitButton variant="secondary">Add offer</SubmitButton>
            </form>
          </div>
        </div>
      </Panel>

      <Panel
        id="notes"
        title="Notes"
        description="Private to you unless you share this application with an advisor."
      >
        <form action={onNote} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="New note" htmlFor="body" className="flex-1">
            <Textarea
              id="body"
              name="body"
              required
              maxLength={10000}
              className="min-h-20"
              placeholder="Interview impressions, questions for admissions…"
            />
          </Field>
          <SubmitButton variant="secondary">Add</SubmitButton>
        </form>
        {data.notes.length ? (
          <ul className="divide-border border-border mt-4 divide-y border-y">
            {data.notes.map((n) => (
              <li
                key={n.id}
                className="flex items-start justify-between gap-3 py-3 text-[0.9375rem]"
              >
                <p className="whitespace-pre-line">{n.body}</p>
                <form action={onDeleteNote}>
                  <input type="hidden" name="noteId" value={n.id} />
                  <button
                    type="submit"
                    className="text-fg-muted hover:text-danger rounded-full p-1.5"
                    aria-label="Delete note"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <div className="border-danger/30 bg-danger-soft flex flex-wrap items-center justify-between gap-3 rounded-lg border px-5 py-4">
        <p className="text-[0.9375rem]">
          <span className="font-bold">Delete this application.</span>{" "}
          <span className="text-fg-muted">Removes its checklist, notes, decision and offers.</span>
        </p>
        <form action={onDelete}>
          <ConfirmSubmit message="Delete this application and its checklist, notes, decision and offers? This cannot be undone.">
            Delete application
          </ConfirmSubmit>
        </form>
      </div>

      <RelatedResources
        categories={[
          "lsac_cas",
          "personal_statements",
          "recommendations",
          "supplemental_essays",
          "fee_waivers",
        ]}
        title="Official application resources"
        limit={5}
        audience="students"
      />
    </div>
  );
}
