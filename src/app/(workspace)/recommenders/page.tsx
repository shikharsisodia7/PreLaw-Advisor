import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { applications, lawSchools, recommenders, recommendationTracking } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize, RECOMMENDATION_STATUSES, toneForStatus } from "@/lib/status";
import { deleteRecommender, saveRecommender } from "@/server/actions/workspace";
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";

export const metadata: Metadata = { title: "Recommenders" };
export const dynamic = "force-dynamic";

const STATUS_HELP: Record<string, string> = {
  planned: "You plan to ask",
  requested: "You asked",
  confirmed: "They agreed",
  submitted: "Submitted to LSAC CAS (as you confirmed)",
  complete: "Done",
};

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
    notes: str(fd, "notes"),
  };
}

function RecForm({ rec, action }: { rec?: Rec; action: (fd: FormData) => Promise<void> }) {
  const p = rec?.id ?? "new";
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {rec ? <input type="hidden" name="id" value={rec.id} /> : null}
      <Field label="Name" htmlFor={`name-${p}`} required>
        <Input
          id={`name-${p}`}
          name="name"
          defaultValue={rec?.name ?? ""}
          required
          maxLength={120}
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
      <Field label="Status" htmlFor={`status-${p}`}>
        <Select id={`status-${p}`} name="status" defaultValue={rec?.status ?? "planned"}>
          {RECOMMENDATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {humanize(s)} — {STATUS_HELP[s]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Requested" htmlFor={`req-${p}`}>
          <Input
            id={`req-${p}`}
            name="requestedOn"
            type="date"
            defaultValue={rec?.requestedOn ?? ""}
          />
        </Field>
        <Field label="Target" htmlFor={`tgt-${p}`}>
          <Input
            id={`tgt-${p}`}
            name="targetDate"
            type="date"
            defaultValue={rec?.targetDate ?? ""}
          />
        </Field>
        <Field label="Completed" htmlFor={`done-${p}`}>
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
          className="min-h-16"
        />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton variant={rec ? "secondary" : "primary"}>
          {rec ? "Save changes" : "Add recommender"}
        </SubmitButton>
      </div>
    </form>
  );
}

export default async function RecommendersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/recommenders");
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
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId)),
  }));

  async function onSave(fd: FormData) {
    "use server";
    backWith("/recommenders", await saveRecommender(toInput(fd)), "Recommender saved.");
  }
  async function onDelete(fd: FormData) {
    "use server";
    backWith("/recommenders", await deleteRecommender(str(fd, "id")), "Recommender removed.");
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Recommenders</h1>
        <p className="text-fg-muted mt-1 text-sm">
          A private planning tracker. PreLaw Advisor is not connected to LSAC and cannot see whether
          a letter has arrived — update the status yourself.
        </p>
      </header>
      <FlashMessage sp={sp} />
      {recs.length ? (
        <ul className="space-y-4">
          {recs.map((r) => {
            const schools = assignments.filter((a) => a.rec === r.id);
            return (
              <li key={r.id}>
                <Card>
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-serif text-lg font-semibold">{r.name}</h2>
                      <p className="text-fg-muted text-xs">
                        {[r.relationship, r.organization].filter(Boolean).join(" · ") ||
                          "No details"}
                        {r.targetDate
                          ? ` · target ${formatDateOnly(r.targetDate, { short: true })}`
                          : ""}
                      </p>
                      <p className="text-fg-muted mt-1 text-xs">
                        {schools.length
                          ? `Assigned to: ${schools.map((s) => s.school).join(", ")}`
                          : "Not assigned to any application yet (assign from an application workspace)."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                      <form action={onDelete}>
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          className="text-fg-muted hover:text-danger rounded p-1"
                          aria-label={`Delete ${r.name}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </form>
                    </div>
                  </div>
                  <details>
                    <summary className="text-primary cursor-pointer text-sm font-medium">
                      Edit
                    </summary>
                    <div className="mt-3">
                      <RecForm rec={r} action={onSave} />
                    </div>
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="No recommenders yet">
          Add the people you plan to ask for letters of recommendation.
        </EmptyState>
      )}
      <Card>
        <CardHeader title="Add a recommender" />
        <RecForm action={onSave} />
      </Card>
    </div>
  );
}
