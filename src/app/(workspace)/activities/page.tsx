import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { Pencil, Trash2 } from "lucide-react";
import { applicantActivities } from "@/db/schema";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_LABELS,
  dateRange,
  estimatedHours,
  sortActivities,
  type ActivityCategory,
} from "@/lib/activities/categories";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { deleteActivity, saveActivity } from "@/server/actions/activities";
import { backWith, bool, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { WorkspaceHeader } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Activities & experience" };
export const dynamic = "force-dynamic";

const PATH = "/activities";

async function onSave(fd: FormData) {
  "use server";
  const id = str(fd, "id") || undefined;
  const res = await saveActivity({
    id,
    category: str(fd, "category") as ActivityCategory,
    title: str(fd, "title"),
    organization: str(fd, "organization"),
    location: str(fd, "location"),
    description: str(fd, "description"),
    startDate: str(fd, "startDate"),
    endDate: str(fd, "endDate"),
    isCurrent: bool(fd, "isCurrent"),
    hoursPerWeek: str(fd, "hoursPerWeek"),
    weeksPerYear: str(fd, "weeksPerYear"),
    includeOnResume: bool(fd, "includeOnResume"),
  });
  backWith(PATH, res, id ? "Activity updated." : "Activity added.");
}

async function onDelete(fd: FormData) {
  "use server";
  backWith(PATH, await deleteActivity(str(fd, "id")), "Activity removed.");
}

export default async function ActivitiesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser(PATH);
  const rows = sortActivities(
    await withUserScope(user.id, (tx) =>
      tx.select().from(applicantActivities).orderBy(asc(applicantActivities.sortOrder)),
    ),
  );
  const editing = sp.edit ? (rows.find((r) => r.id === sp.edit) ?? null) : null;
  const byCategory = ACTIVITY_CATEGORIES.map((c) => ({
    category: c,
    rows: rows.filter((r) => r.category === c),
  })).filter((g) => g.rows.length);
  const legal = rows.filter((r) => r.category === "legal_internship").length;
  const current = rows.filter((r) => r.isCurrent).length;

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        section="Preparation"
        title="Activities & experience"
        description="Internships, jobs, research, leadership and service, in one place. Use it to plan your résumé and your application's experience sections. Private to you."
        actions={
          rows.length ? (
            <ButtonLink href="/activities/resume" variant="secondary">
              Résumé view
            </ButtonLink>
          ) : null
        }
      />
      <FlashMessage sp={sp} />

      {rows.length ? (
        <dl className="border-border grid overflow-hidden rounded-lg border sm:grid-cols-3">
          {[
            ["Activities entered", rows.length],
            ["Legal experience", legal],
            ["Ongoing now", current],
          ].map(([label, n]) => (
            <div
              key={label}
              className="border-border border-b px-5 py-3 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
            >
              <dt className="t-meta">{label}</dt>
              <dd className="num text-2xl font-bold">{n}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          {byCategory.length ? (
            byCategory.map((g) => (
              <Panel
                key={g.category}
                id={`cat-${g.category}`}
                title={ACTIVITY_LABELS[g.category]}
                description={`${g.rows.length} ${g.rows.length === 1 ? "entry" : "entries"}`}
                flush
              >
                <ul className="divide-border divide-y">
                  {g.rows.map((a) => {
                    const hours = estimatedHours(a);
                    return (
                      <li key={a.id} className="flex gap-4 px-5 py-4 sm:px-6">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold">
                            {a.title}
                            {a.organization ? (
                              <span className="font-normal">, {a.organization}</span>
                            ) : null}
                          </p>
                          <p className="t-meta mt-0.5">
                            {[dateRange(a), a.location].filter(Boolean).join(" · ") ||
                              "No dates entered"}
                            {a.hoursPerWeek !== null ? ` · ${Number(a.hoursPerWeek)} hrs/week` : ""}
                            {a.weeksPerYear !== null ? ` · ${a.weeksPerYear} weeks/year` : ""}
                            {hours !== null
                              ? ` · about ${hours.toLocaleString("en-US")} hours a year (your estimate)`
                              : ""}
                          </p>
                          {a.description ? (
                            <p className="mt-2 text-[0.9375rem] whitespace-pre-line">
                              {a.description}
                            </p>
                          ) : null}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {a.isCurrent ? <Badge tone="info">Ongoing</Badge> : null}
                            {!a.includeOnResume ? <Badge>Not on résumé</Badge> : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-start gap-1">
                          <Link
                            href={`${PATH}?edit=${a.id}#activity-form`}
                            className="text-fg-muted hover:text-primary rounded-full p-2"
                            aria-label={`Edit ${a.title}`}
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </Link>
                          <form action={onDelete}>
                            <input type="hidden" name="id" value={a.id} />
                            <button
                              type="submit"
                              className="text-fg-muted hover:text-danger rounded-full p-2"
                              aria-label={`Delete ${a.title}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </form>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            ))
          ) : (
            <EmptyState title="No activities yet">
              Add the experiences that shaped you: legal internships and court or clinic work, jobs,
              research, leadership roles, service. Law schools ask about all of them, and you can
              turn this list into a résumé at any time.
            </EmptyState>
          )}
        </div>

        <Panel
          id="activity-form"
          title={editing ? "Edit activity" : "Add an activity"}
          description="Required fields are marked with an asterisk."
          className="self-start xl:sticky xl:top-44"
        >
          <form action={onSave} className="space-y-4" key={editing?.id ?? "new"}>
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label="Type of experience" htmlFor="category" required>
              <Select
                id="category"
                name="category"
                defaultValue={editing?.category ?? "legal_internship"}
              >
                {ACTIVITY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {ACTIVITY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Role or title" htmlFor="title" required>
              <Input
                id="title"
                name="title"
                required
                maxLength={200}
                defaultValue={editing?.title ?? ""}
                placeholder="e.g. Legal intern"
              />
            </Field>
            <Field label="Organization" htmlFor="organization">
              <Input
                id="organization"
                name="organization"
                maxLength={200}
                defaultValue={editing?.organization ?? ""}
              />
            </Field>
            <Field label="Location" htmlFor="location">
              <Input
                id="location"
                name="location"
                maxLength={200}
                defaultValue={editing?.location ?? ""}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date" htmlFor="startDate">
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={editing?.startDate ?? ""}
                />
              </Field>
              <Field label="End date" htmlFor="endDate">
                <Input
                  id="endDate"
                  name="endDate"
                  type="date"
                  defaultValue={editing?.endDate ?? ""}
                />
              </Field>
            </div>
            <Checkbox
              name="isCurrent"
              label="I am still doing this"
              defaultChecked={editing?.isCurrent ?? false}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Hours per week" htmlFor="hoursPerWeek">
                <Input
                  id="hoursPerWeek"
                  name="hoursPerWeek"
                  type="number"
                  min={0}
                  max={168}
                  step="0.5"
                  defaultValue={
                    editing?.hoursPerWeek !== null && editing ? Number(editing.hoursPerWeek) : ""
                  }
                />
              </Field>
              <Field label="Weeks per year" htmlFor="weeksPerYear">
                <Input
                  id="weeksPerYear"
                  name="weeksPerYear"
                  type="number"
                  min={0}
                  max={52}
                  step="1"
                  defaultValue={editing?.weeksPerYear ?? ""}
                />
              </Field>
            </div>
            <Field
              label="What you did"
              htmlFor="description"
              hint="Responsibilities and results, in your own words. Up to 2,000 characters."
            >
              <Textarea
                id="description"
                name="description"
                maxLength={2000}
                defaultValue={editing?.description ?? ""}
              />
            </Field>
            <Checkbox
              name="includeOnResume"
              label="Include on my résumé"
              defaultChecked={editing?.includeOnResume ?? true}
            />
            <div className="flex flex-wrap gap-2">
              <SubmitButton>{editing ? "Save changes" : "Add activity"}</SubmitButton>
              {editing ? (
                <ButtonLink href={PATH} variant="ghost">
                  Cancel
                </ButtonLink>
              ) : null}
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
