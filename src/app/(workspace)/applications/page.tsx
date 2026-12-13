import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, gte, inArray, isNull, isNotNull, notInArray } from "drizzle-orm";
import { applicationChecklistItems, userDeadlines } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { FEE_STATE_LABELS, feeState, feeSummary } from "@/lib/fees";
import { humanize, PREPARING_STATUSES, toneForStatus } from "@/lib/status";
import { chooseEnrollment, clearEnrollment } from "@/server/actions/applications";
import { backWith, str } from "@/server/forms";
import { listApplications } from "@/server/workspace-queries";
import { fmt } from "@/components/data/value";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Panel, ProgressBar } from "@/components/ui/panel";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";
import { FilterTabs, StatGrid } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Applications" };
export const dynamic = "force-dynamic";

/** Status groups for the filter row; every application status falls in exactly one. */
const GROUPS = {
  preparing: { label: "In preparation", statuses: [...PREPARING_STATUSES] as string[] },
  submitted: {
    label: "Submitted",
    statuses: ["submitted", "complete", "under_review", "interview", "interview_completed"],
  },
  decision: {
    label: "Decision",
    statuses: ["waitlisted", "deferred", "admitted", "rejected", "deposited", "attending"],
  },
  withdrawn: { label: "Withdrawn", statuses: ["withdrawn"] },
} as const;
type GroupKey = keyof typeof GROUPS;
const groupOf = (status: string): GroupKey =>
  (Object.keys(GROUPS) as GroupKey[]).find((k) =>
    (GROUPS[k].statuses as readonly string[]).includes(status),
  ) ?? "preparing";

type Next = { date: string; title: string };
type App = Awaited<ReturnType<typeof listApplications>>[number];

async function onChoose(fd: FormData) {
  "use server";
  backWith(
    "/applications#enrollment",
    await chooseEnrollment(str(fd, "id")),
    "Enrollment decision saved.",
  );
}

async function onUndoChoice(fd: FormData) {
  "use server";
  backWith(
    "/applications#enrollment",
    await clearEnrollment(str(fd, "id")),
    "Enrollment decision cleared.",
  );
}

const ADMITTED = new Set(["admitted", "deposited"]);

/** The one school the student will attend, chosen from their admitted applications. */
function EnrollmentPanel({ apps }: Readonly<{ apps: App[] }>) {
  const chosen = apps.find((a) => a.status === "attending");
  const admitted = apps.filter(
    (a) =>
      ADMITTED.has(a.status) || (a.decision?.outcome === "admitted" && a.status !== "withdrawn"),
  );
  return (
    <Panel
      id="enrollment"
      title="Final enrollment decision"
      description="Choose the school you will attend once you have its offer. This is your own record: tell the school (and withdraw elsewhere) directly; PreLaw Advisor contacts no one."
    >
      <EnrollmentChoice chosen={chosen} admitted={admitted} />
    </Panel>
  );
}

/** The chosen school, the admitted schools to choose from, or a note that there are none yet. */
function EnrollmentChoice({
  chosen,
  admitted,
}: Readonly<{ chosen: App | undefined; admitted: App[] }>) {
  if (chosen)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.9375rem]">
          You plan to attend{" "}
          <Link href={`/applications/${chosen.id}`} className="font-semibold hover:underline">
            {chosen.schoolName}
          </Link>{" "}
          ({chosen.cycleLabel.replace("-", "–")}).
        </p>
        <form action={onUndoChoice}>
          <input type="hidden" name="id" value={chosen.id} />
          <SubmitButton variant="secondary" size="sm">
            Undo this choice
          </SubmitButton>
        </form>
      </div>
    );
  if (admitted.length)
    return (
      <ul className="divide-border border-border divide-y border-y">
        {admitted.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span>
              <Link href={`/applications/${a.id}`} className="font-semibold hover:underline">
                {a.schoolName}
              </Link>{" "}
              <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
            </span>
            <form action={onChoose}>
              <input type="hidden" name="id" value={a.id} />
              <ConfirmSubmit
                variant="secondary"
                message={`Record that you will attend ${a.schoolName}? Your other applications are not changed.`}
              >
                I will attend<span className="sr-only"> {a.schoolName}</span>
              </ConfirmSubmit>
            </form>
          </li>
        ))}
      </ul>
    );
  return (
    <p className="text-fg-muted text-[0.9375rem]">
      No admitted applications yet. Record each decision on its application record; admitted schools
      will be listed here. Compare offers on{" "}
      <Link href="/costs" className="link">
        Offers &amp; cost calculator
      </Link>
      .
    </p>
  );
}

/** Application fees: what was entered, paid or waived. Missing amounts are never shown as $0. */
function FeesPanel({ apps }: Readonly<{ apps: App[] }>) {
  const sum = feeSummary(apps);
  return (
    <Panel
      id="fees"
      title="Application fees"
      description="From the fee, paid and waiver fields on each application record. Pay fees and request waivers through LSAC or the school."
      flush
    >
      <dl className="border-border grid grid-cols-2 border-b sm:grid-cols-4">
        {[
          ["Paid", fmt.usd(sum.paid)],
          ["Still to pay", fmt.usd(sum.outstanding)],
          ["Waived", String(sum.waived)],
          ["No amount entered", String(sum.notEntered)],
        ].map(([k, v]) => (
          <div key={k} className="border-border border-r px-5 py-3 last:border-r-0 sm:px-6">
            <dt className="t-meta">{k}</dt>
            <dd className="num text-lg font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <DataTable caption="Application fees by school" captionHidden>
        <thead>
          <tr>
            <Th>School</Th>
            <Th className="text-right">Fee</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {apps.map((a) => (
            <tr key={a.id}>
              <Td>
                <Link href={`/applications/${a.id}#status`} className="hover:underline">
                  {a.schoolName}
                </Link>
              </Td>
              <Td className="num text-right">
                {a.applicationFee === null ? (
                  <span className="text-fg-muted">Not entered</span>
                ) : (
                  fmt.usd(a.applicationFee)
                )}
              </Td>
              <Td>{FEE_STATE_LABELS[feeState(a)]}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  );
}

/**
 * The next open date for each application: the earliest of its own deadlines that are not done
 * and its checklist items with a due date that are not finished. Only dates the student or a
 * verified import entered; nothing is estimated.
 */
async function nextDates(userId: string, ids: string[], today: string) {
  const next = new Map<string, Next>();
  if (!ids.length) return next;
  const [deadlines, items] = await withUserScope(userId, (tx) =>
    Promise.all([
      tx
        .select({
          app: userDeadlines.applicationId,
          date: userDeadlines.dueDate,
          title: userDeadlines.title,
        })
        .from(userDeadlines)
        .where(
          and(
            inArray(userDeadlines.applicationId, ids),
            isNull(userDeadlines.completedAt),
            gte(userDeadlines.dueDate, today),
          ),
        )
        .orderBy(asc(userDeadlines.dueDate)),
      tx
        .select({
          app: applicationChecklistItems.applicationId,
          date: applicationChecklistItems.dueDate,
          title: applicationChecklistItems.title,
        })
        .from(applicationChecklistItems)
        .where(
          and(
            inArray(applicationChecklistItems.applicationId, ids),
            isNotNull(applicationChecklistItems.dueDate),
            gte(applicationChecklistItems.dueDate, today),
            notInArray(applicationChecklistItems.status, [
              "submitted",
              "complete",
              "not_applicable",
            ]),
          ),
        )
        .orderBy(asc(applicationChecklistItems.dueDate)),
    ]),
  );
  for (const r of [...deadlines, ...items]) {
    if (!r.app || !r.date) continue;
    const cur = next.get(r.app);
    // Date-only strings compare correctly as text (YYYY-MM-DD).
    if (!cur || r.date < cur.date) next.set(r.app, { date: r.date, title: r.title });
  }
  return next;
}

export default async function ApplicationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/applications");
  const today = todayIn();
  const apps = await listApplications(user.id);
  const next = await nextDates(
    user.id,
    apps.map((a) => a.id),
    today,
  );
  const filter = sp.status && sp.status in GROUPS ? (sp.status as GroupKey) : null;
  const shown = filter ? apps.filter((a) => groupOf(a.status) === filter) : apps;
  const counts = Object.fromEntries(
    (Object.keys(GROUPS) as GroupKey[]).map((k) => [
      k,
      apps.filter((a) => groupOf(a.status) === k).length,
    ]),
  ) as Record<GroupKey, number>;
  const checklistDone = apps.filter((a) => a.progress.label === "Complete").length;

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Applications"
        title="Application overview"
        description="One record per school and cycle, each with a checklist built from that school's verified requirements, plus essays, recommendations, documents, decision and offers."
        actions={<ButtonLink href="/schools">Add a school</ButtonLink>}
      />
      <FlashMessage sp={sp} />

      {apps.length === 0 ? (
        <EmptyState
          title="No applications yet"
          action={
            <ButtonLink href="/schools" variant="secondary">
              Browse schools
            </ButtonLink>
          }
        >
          Open a school page and choose &ldquo;Add to my applications&rdquo; to create a record with
          a checklist built from verified requirements. It will be listed here with its progress,
          status and next date.
        </EmptyState>
      ) : (
        <>
          <StatGrid
            items={[
              { label: "Applications", value: apps.length },
              { label: "In preparation", value: counts.preparing },
              { label: "Submitted", value: counts.submitted },
              { label: "Checklists complete", value: `${checklistDone} of ${apps.length}` },
            ]}
          />

          <section aria-labelledby="apps-h" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="apps-h" className="t-h3">
                {filter ? GROUPS[filter].label : "All applications"}
              </h2>
              <FilterTabs
                label="Filter applications by status"
                items={[
                  { href: "/applications", label: "All", count: apps.length, current: !filter },
                  ...(Object.keys(GROUPS) as GroupKey[])
                    .filter((k) => counts[k] > 0)
                    .map((k) => ({
                      href: `/applications?status=${k}`,
                      label: GROUPS[k].label,
                      count: counts[k],
                      current: filter === k,
                    })),
                ]}
              />
            </div>

            {shown.length === 0 ? (
              <EmptyState
                title="No applications with this status"
                action={
                  <Link href="/applications" className="link text-sm font-semibold">
                    Show all applications
                  </Link>
                }
              />
            ) : (
              <DataTable caption="Your applications" captionHidden className="rounded-lg border">
                <thead>
                  <tr>
                    <Th>School</Th>
                    <Th>Cycle</Th>
                    <Th>Checklist</Th>
                    <Th>Next date</Th>
                    <Th>Status</Th>
                    <Th>Decision</Th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => {
                    const n = next.get(a.id);
                    const u = n ? urgency(n.date, today) : null;
                    return (
                      <tr key={a.id} className="hover:bg-surface-muted">
                        <Td className="min-w-48">
                          <Link
                            href={`/applications/${a.id}`}
                            className="hover:text-primary font-semibold hover:underline"
                          >
                            {a.schoolName}
                          </Link>
                          <span className="t-meta block">
                            {a.track === "part_time" ? "Part-time J.D." : "Full-time J.D."}
                            {a.earlyDecision ? " · Early Decision" : ""}
                          </span>
                        </Td>
                        <Td className="num whitespace-nowrap">{a.cycleLabel.replace("-", "–")}</Td>
                        <Td className="min-w-36">
                          {a.progress.applicable ? (
                            <>
                              <span className="num text-sm font-semibold">
                                {a.progress.done} of {a.progress.applicable}
                              </span>
                              <ProgressBar
                                className="mt-1.5"
                                value={a.progress.percent}
                                label={`${a.schoolName} checklist`}
                                tone={a.progress.label === "Complete" ? "success" : "primary"}
                              />
                            </>
                          ) : (
                            <span className="text-fg-muted">No checklist</span>
                          )}
                        </Td>
                        <Td className="min-w-36">
                          {n ? (
                            <>
                              <span className="num font-semibold whitespace-nowrap">
                                {formatDateOnly(n.date, { short: true })}
                              </span>
                              <span
                                className={cn(
                                  "block text-xs",
                                  u === "today" || u === "this_week"
                                    ? "text-warning font-semibold"
                                    : "text-fg-muted",
                                )}
                              >
                                {relativeLabel(n.date, today)}
                              </span>
                              <span className="t-meta line-clamp-1 block">{n.title}</span>
                            </>
                          ) : (
                            <span className="text-fg-muted">None upcoming</span>
                          )}
                        </Td>
                        <Td>
                          <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
                        </Td>
                        <Td>
                          {a.decision ? (
                            <Badge tone={toneForStatus(a.decision.outcome)}>
                              {humanize(a.decision.outcome)}
                            </Badge>
                          ) : (
                            <span className="text-fg-muted whitespace-nowrap">None yet</span>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            )}
            <p className="t-meta">
              Next date is the earliest open deadline or checklist due date you have for that
              school. Add deadlines on{" "}
              <Link href="/deadlines" className="link">
                Deadlines &amp; calendar
              </Link>
              .
            </p>
          </section>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <EnrollmentPanel apps={apps} />
            <FeesPanel apps={apps} />
          </div>
        </>
      )}
    </div>
  );
}
