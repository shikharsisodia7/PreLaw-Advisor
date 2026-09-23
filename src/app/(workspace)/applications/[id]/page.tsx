import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
} from "@/server/actions/workspace";
import { backWith, bool, str } from "@/server/forms";
import { fmt } from "@/components/data/value";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Application workspace" };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function ApplicationPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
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
  async function onImportDeadlines() {
    "use server";
    const res = await importOfficialDeadlines(id);
    backWith(
      path,
      res,
      res.ok
        ? res.data.added
          ? `${res.data.added} official deadline(s) added to your calendar.`
          : "No verified official deadlines are available to import yet."
        : "",
    );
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

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-fg-muted text-sm">
        <Link href="/applications" className="hover:underline">
          Applications
        </Link>{" "}
        / <span className="text-fg">{data.school.name}</span>
      </nav>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{data.school.name}</h1>
          <p className="text-fg-muted mt-1 flex flex-wrap items-center gap-2 text-sm">
            {data.cycle} cycle · {a.track === "part_time" ? "Part-time" : "Full-time"} J.D.
            <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
            <Link
              href={`/schools/${data.school.slug}?tab=requirements&cycle=${data.cycle}`}
              className="text-primary hover:underline"
            >
              Official requirements
            </Link>
          </p>
        </div>
        <div className="w-56">
          <div className="text-fg-muted mb-1 flex justify-between text-xs">
            <span>{progress.label}</span>
            <span>{progress.percent}%</span>
          </div>
          <div
            className="bg-surface-muted h-2 rounded-full"
            role="progressbar"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Checklist completion"
          >
            <div
              className="bg-primary h-2 rounded-full"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </header>
      <FlashMessage sp={sp} />

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Checklist"
              description="Requirement items come only from requirements verified against official sources. Add your own items anytime."
              action={
                <form action={onRegenerate}>
                  <SubmitButton variant="secondary" size="sm" pendingText="Checking…">
                    Refresh from requirements
                  </SubmitButton>
                </form>
              }
            />
            {data.items.length ? (
              <ul className="divide-border border-border divide-y rounded-lg border">
                {data.items.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium ${i.status === "complete" || i.status === "not_applicable" ? "text-fg-muted line-through" : ""}`}
                      >
                        {i.title}
                      </p>
                      <p className="text-fg-muted text-xs">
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
                        className="h-8 w-36 text-xs"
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
                          className="text-fg-muted hover:text-danger rounded p-1"
                          aria-label={`Delete ${i.title}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">No checklist items yet.</p>
            )}
            <form
              action={onAddItem}
              className="mt-4 grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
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
          </Card>

          <Card>
            <CardHeader
              title="Essays for this application"
              description="Link essays from your essay workspace — one essay can serve several schools without duplicating text."
            />
            {data.essays.length ? (
              <ul className="divide-border border-border divide-y rounded-lg border text-sm">
                {data.essays.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      <Link href={`/essays/${e.id}`} className="font-medium hover:underline">
                        {e.title}
                      </Link>{" "}
                      <Badge className="ml-1" tone={toneForStatus(e.status)}>
                        {humanize(e.status)}
                      </Badge>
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
              <p className="text-fg-muted text-sm">
                <Link href="/essays" className="text-primary hover:underline">
                  Create an essay
                </Link>{" "}
                to link it here.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Recommendations"
              description="Private tracker — PreLaw Advisor has no connection to LSAC and cannot see letter status there."
            />
            {data.recs.length ? (
              <ul className="divide-border border-border divide-y rounded-lg border text-sm">
                {data.recs.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      {r.name}{" "}
                      <Badge className="ml-1" tone={toneForStatus(r.status)}>
                        {humanize(r.status)}
                      </Badge>
                    </span>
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
              <p className="text-fg-muted text-sm">
                <Link href="/recommenders" className="text-primary hover:underline">
                  Add recommenders
                </Link>{" "}
                to assign letters.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Deadlines"
              action={
                <form action={onImportDeadlines}>
                  <SubmitButton variant="secondary" size="sm" pendingText="Importing…">
                    Import official deadlines
                  </SubmitButton>
                </form>
              }
            />
            {data.deadlines.length ? (
              <ul className="divide-border divide-y text-sm">
                {data.deadlines.map((x) => (
                  <li key={x.id} className="flex justify-between py-2">
                    <span>
                      {x.title}{" "}
                      {x.source === "official" ? (
                        <Badge className="ml-1" tone="info">
                          Official
                        </Badge>
                      ) : null}
                    </span>
                    <span className="num">{formatDateOnly(x.dueDate, { short: true })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">
                No deadlines yet. Import verified official deadlines or add your own on the{" "}
                <Link href="/deadlines" className="text-primary hover:underline">
                  Deadlines
                </Link>{" "}
                page.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader title="Notes" />
            <form action={onNote} className="mb-3 flex gap-2">
              <label htmlFor="body" className="sr-only">
                New note
              </label>
              <Textarea
                id="body"
                name="body"
                required
                maxLength={10000}
                className="min-h-10"
                placeholder="Interview impressions, questions for admissions…"
              />
              <SubmitButton variant="secondary">Add</SubmitButton>
            </form>
            <ul className="space-y-2">
              {data.notes.map((n) => (
                <li
                  key={n.id}
                  className="border-border flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <p className="whitespace-pre-line">{n.body}</p>
                  <form action={onDeleteNote}>
                    <input type="hidden" name="noteId" value={n.id} />
                    <button
                      className="text-fg-muted hover:text-danger rounded p-1"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Status & fees" as="h2" />
            <form action={onUpdate} className="space-y-3">
              <Field label="Status" htmlFor="status">
                <Select id="status" name="status" defaultValue={a.status}>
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
              <div className="grid grid-cols-2 gap-2">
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
              <div className="flex gap-4">
                <Checkbox name="feeWaived" label="Fee waived" defaultChecked={a.feeWaived} />
                <Checkbox name="feePaid" label="Fee paid" defaultChecked={a.feePaid} />
              </div>
              <Field label="Notes" htmlFor="notes">
                <Textarea id="notes" name="notes" defaultValue={a.notes ?? ""} maxLength={10000} />
              </Field>
              <SubmitButton className="w-full">Save</SubmitButton>
            </form>
            {data.history.length ? (
              <details className="text-fg-muted mt-3 text-xs">
                <summary className="cursor-pointer">Status history</summary>
                <ol className="mt-2 space-y-1">
                  {data.history.map((h) => (
                    <li key={h.id}>
                      {new Date(h.changedAt).toLocaleDateString("en-US")}:{" "}
                      {h.fromStatus ? `${humanize(h.fromStatus)} → ` : ""}
                      {humanize(h.toStatus)}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Decision" as="h2" />
            <form action={onDecision} className="space-y-3">
              <Field label="Outcome" htmlFor="outcome">
                <Select id="outcome" name="outcome" defaultValue={d?.outcome ?? "admitted"}>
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
              <div className="grid grid-cols-2 gap-2">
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
              <div className="grid grid-cols-2 gap-2">
                <Field label="Paid on" htmlFor="depositPaidOn">
                  <Input
                    id="depositPaidOn"
                    name="depositPaidOn"
                    type="date"
                    defaultValue={d?.depositPaidOn ?? ""}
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
              <SubmitButton className="w-full" variant="secondary">
                Save decision
              </SubmitButton>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Scholarship offers"
              as="h2"
              description="Enter offers exactly as written in your award letter."
            />
            {data.offers.length ? (
              <ul className="mb-3 space-y-2 text-sm">
                {data.offers.map((o) => (
                  <li
                    key={o.id}
                    className="border-border flex items-start justify-between gap-2 rounded-lg border px-3 py-2"
                  >
                    <div>
                      <p className="font-medium">
                        {o.name || humanize(o.type)}: {fmt.usd(o.annualAmount)}/yr × {o.years}
                      </p>
                      {o.isConditional ? (
                        <p className="text-warning text-xs">
                          Conditional{o.conditionDetails ? `: ${o.conditionDetails}` : ""}
                        </p>
                      ) : null}
                      {o.renewalConditions ? (
                        <p className="text-fg-muted text-xs">Renewal: {o.renewalConditions}</p>
                      ) : null}
                    </div>
                    <form action={onDeleteOffer}>
                      <input type="hidden" name="offerId" value={o.id} />
                      <button
                        className="text-fg-muted hover:text-danger rounded p-1"
                        aria-label="Delete offer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : null}
            <form action={onOffer} className="space-y-3">
              <Field label="Name (optional)" htmlFor="oname">
                <Input id="oname" name="name" maxLength={200} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Type" htmlFor="type">
                  <Select id="type" name="type">
                    {["merit", "need_based", "named", "conditional_merit", "other"].map((t) => (
                      <option key={t} value={t}>
                        {humanize(t)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Per year ($)" htmlFor="annualAmount">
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
              <SubmitButton className="w-full" variant="secondary">
                Add offer
              </SubmitButton>
            </form>
          </Card>

          {data.docs.length ? (
            <Card>
              <CardHeader title="Linked documents" as="h2" />
              <ul className="text-sm">
                {data.docs.map((x) => (
                  <li key={x.id}>
                    <Link href="/documents" className="hover:underline">
                      {x.title}
                    </Link>{" "}
                    <span className="text-fg-muted">· {humanize(x.kind)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <form action={onDelete}>
            <ConfirmSubmit message="Delete this application and its checklist, notes, decision and offers? This cannot be undone.">
              Delete application
            </ConfirmSubmit>
          </form>
        </aside>
      </div>
    </div>
  );
}
