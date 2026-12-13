import type { ReactNode } from "react";
import Link from "next/link";
import { formatDateOnly, relativeLabel } from "@/lib/deadlines";
import { humanize } from "@/lib/status";
import { NOTE_VISIBILITY } from "@/lib/advising/labels";
import { SCOPE_INFO } from "@/lib/advising/scopes";
import { formatDayInZone } from "@/lib/advising/time";
import {
  applicationReadiness,
  deadlineAwareness,
  highestOfficialLsat,
  type AppReadiness,
  type ReadinessApp,
} from "@/lib/advising/readiness";
import type { getAdvisorStudent } from "@/server/advising";
import { PrintButton } from "@/components/lsat/print-button";

/*
 * Printable advising summary and application-readiness report for one student, built only
 * from what getAdvisorStudent returned under the advisor's RLS scope. A section whose scope is
 * not granted is null there, and renders "Not shared by the student" with no data at all.
 */

export type StudentRecord = NonNullable<Awaited<ReturnType<typeof getAdvisorStudent>>>;

const NR = "Not reported";
const text = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? NR : String(v);

export const WHOLE_SCOPE_ORDER = [
  "profile",
  "lsat",
  "saved_schools",
  "applications",
  "deadlines",
  "progress",
] as const;

/** The earliest active grant for a scope, or null when it is not shared. */
export function sharedSince(grants: StudentRecord["grants"], scope: string): Date | null {
  const dates = grants.filter((g) => g.scope === scope).map((g) => g.grantedAt.getTime());
  return dates.length ? new Date(Math.min(...dates)) : null;
}

export function ReportToolbar({
  studentId,
  current,
}: Readonly<{ studentId: string; current: "summary" | "readiness" }>) {
  const base = `/advisor-portal/students/${encodeURIComponent(studentId)}`;
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Breadcrumb" className="t-meta">
        <Link href="/advisor-portal/students" className="hover:underline">
          Students
        </Link>{" "}
        /{" "}
        <Link href={base} className="hover:underline">
          Student record
        </Link>{" "}
        /{" "}
        <span className="text-fg font-semibold">
          {current === "summary" ? "Advising summary" : "Application readiness"}
        </span>
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        {current === "summary" ? (
          <Link className="link text-sm font-semibold" href={`${base}/readiness`}>
            Application readiness report
          </Link>
        ) : (
          <Link className="link text-sm font-semibold" href={`${base}/print`}>
            Advising summary
          </Link>
        )}
        <PrintButton />
      </div>
    </div>
  );
}

function ReportFrame({
  kind,
  s,
  advisorName,
  tz,
  children,
}: Readonly<{
  kind: string;
  s: StudentRecord;
  advisorName: string;
  tz: string;
  children: ReactNode;
}>) {
  return (
    <article className="border-border bg-surface print-plain mx-auto max-w-[52rem] rounded-lg border px-6 py-8 sm:px-10">
      <header className="border-border-strong border-b pb-3">
        <p className="t-eyebrow text-fg-muted text-[0.6875rem]">{kind}</p>
        <h1 className="mt-1 text-[1.5rem] font-bold tracking-tight">
          {s.student?.name ?? "Student"}
        </h1>
        <p className="t-meta mt-1">
          Prepared by {advisorName} on {formatDayInZone(new Date(), tz)} · connected since{" "}
          {formatDayInZone(s.relationship.respondedAt ?? s.relationship.createdAt, tz)}
        </p>
        <p className="text-fg-muted mt-2 text-sm">
          Shows only what the student shares with you at the time of printing, as they entered it.
          Sections they have not shared contain no data. Student-entered information is not verified
          with LSAC or the schools.
        </p>
      </header>
      <div className="mt-6 space-y-7">{children}</div>
    </article>
  );
}

function Section({
  title,
  shared,
  children,
}: Readonly<{ title: string; shared: boolean; children?: ReactNode }>) {
  return (
    <section aria-label={title} className="break-inside-avoid">
      <h2 className="border-border border-b pb-1 text-[1.0625rem] font-bold">{title}</h2>
      <div className="mt-2 text-sm">
        {shared ? children : <p className="text-fg-muted italic">Not shared by the student.</p>}
      </div>
    </section>
  );
}

function Rows({ rows }: Readonly<{ rows: Array<[string, ReactNode]> }>) {
  return (
    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[14rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-muted">{k}</dt>
          <dd className="min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One table row: `key` is the record's own id (or a fixed label), never its position. */
type TableRow = { key: string; cells: ReactNode[] };

function Table({
  caption,
  head,
  rows,
  empty,
}: Readonly<{ caption: string; head: string[]; rows: TableRow[]; empty: string }>) {
  if (!rows.length) return <p className="text-fg-muted">{empty}</p>;
  return (
    <table className="w-full border-collapse text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-border border-b">
          {head.map((h) => (
            <th key={h} scope="col" className="py-1.5 pr-3 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-border border-b align-top">
            {r.cells.map((c, j) => (
              <td key={head[j]} className="py-1.5 pr-3">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SharingTable({ s, tz }: Readonly<{ s: StudentRecord; tz: string }>) {
  const progressViaApps =
    !sharedSince(s.grants, "progress") && sharedSince(s.grants, "applications");
  return (
    <Table
      caption="What the student shares with you"
      head={["Category", "Shared"]}
      empty=""
      rows={[
        ...WHOLE_SCOPE_ORDER.map((scope) => {
          const since = sharedSince(s.grants, scope);
          let shared: string;
          if (since) shared = `Since ${formatDayInZone(since, tz)}`;
          else if (scope === "progress" && progressViaApps)
            shared = "Counts included with Applications";
          else shared = "Not shared";
          return { key: scope, cells: [SCOPE_INFO[scope].label, shared] };
        }),
        {
          key: "essays",
          cells: ["Essays", s.essays.length ? `${s.essays.length} shared` : "None shared"],
        },
        {
          key: "documents",
          cells: ["Documents", s.documents.length ? `${s.documents.length} shared` : "None shared"],
        },
      ]}
    />
  );
}

function decisionText(d: Readonly<{ decision: ReadinessApp["decision"] }>) {
  if (!d.decision) return "—";
  const date = d.decision.decisionDate
    ? ` (${formatDateOnly(d.decision.decisionDate, { short: true })})`
    : "";
  return `${humanize(d.decision.outcome)}${date}`;
}

type SharedEssay = StudentRecord["essays"][number];

/** "Version 3, 640 words (limit 650)", or that nothing is saved yet. */
function latestVersionText(e: SharedEssay) {
  if (!e.latest) return "No saved version";
  const limit = e.wordLimit ? ` (limit ${e.wordLimit})` : "";
  return `Version ${e.latest.versionNumber}, ${e.latest.wordCount} words${limit}`;
}

/** "640 of 650", or the word count alone when the essay has no limit. */
function wordsText(e: SharedEssay) {
  if (!e.latest) return "No saved version";
  return e.wordLimit ? `${e.latest.wordCount} of ${e.wordLimit}` : `${e.latest.wordCount}`;
}

/** "4 of 6 done · 2 open", or that the application has no checklist. */
function checklistText(a: AppReadiness) {
  if (!a.checklistTotal) return "No checklist";
  const open = a.openItems ? ` · ${a.openItems} open` : "";
  return `${a.checklistDone} of ${a.checklistTotal} done${open}`;
}

function ProgressRows({ p }: Readonly<{ p: NonNullable<StudentRecord["progress"]> }>) {
  return (
    <Rows
      rows={[
        ["Applications", p.applications],
        ["Submitted or further along", p.submitted],
        ["Decisions recorded", p.decided],
        ["Checklist items done", `${p.checklist_done} of ${p.checklist_total}`],
        ["Essays (final)", `${p.essays_total} (${p.essays_final} final)`],
        ["Open deadlines in the next 30 days", p.deadlines_next_30],
      ]}
    />
  );
}

/** The advising summary: everything shared, in brief, plus notes shared with the student. */
export function AdvisingSummary({
  s,
  advisorName,
  tz,
  today,
}: Readonly<{ s: StudentRecord; advisorName: string; tz: string; today: string }>) {
  const official = s.lsat?.scores.filter((x) => x.test === "lsat" && x.attemptKind === "official");
  const sharedNotes = s.notes.filter((n) => n.visibility === "shared_with_student");
  const dl = s.deadlines ? deadlineAwareness(s.deadlines, today) : null;
  return (
    <ReportFrame kind="Advising summary" s={s} advisorName={advisorName} tz={tz}>
      <Section title="What is shared" shared>
        <SharingTable s={s} tz={tz} />
      </Section>

      <Section title="Profile" shared={Boolean(s.profile)}>
        {s.profile?.profile ? (
          <Rows
            rows={[
              ["Name on profile", text(s.profile.profile.fullName)],
              ["Undergraduate institution", text(s.profile.profile.undergraduateInstitution)],
              ["Graduation year", text(s.profile.profile.graduationYear)],
              [
                "Majors and minors (as written)",
                s.profile.majors.length
                  ? s.profile.majors
                      .map(
                        (m) =>
                          `${m.customName ?? m.originalText ?? m.cipTitle ?? "—"} (${humanize(m.kind)})`,
                      )
                      .join("; ")
                  : text(s.profile.profile.undergraduateMajor),
              ],
              ["LSAC CAS GPA", text(s.profile.profile.casGpa?.toFixed(2))],
              ["Self-reported GPA", text(s.profile.profile.selfReportedGpa?.toFixed(2))],
              [
                "Areas of law of interest",
                s.profile.areas.length ? s.profile.areas.join(", ") : NR,
              ],
              ["Desired start year", text(s.profile.profile.desiredStartYear)],
            ]}
          />
        ) : (
          <p className="text-fg-muted">Shared, but not filled in yet.</p>
        )}
      </Section>

      <Section title="LSAT history" shared={Boolean(s.lsat)}>
        {s.lsat ? (
          <div className="space-y-3">
            <Rows
              rows={[
                ["Highest completed official LSAT", text(highestOfficialLsat(s.lsat.scores))],
                ["Official attempts entered", official?.length ?? 0],
                ["Target score", text(s.lsat.target?.targetScore)],
                [
                  "Target test date",
                  s.lsat.target?.targetTestDate ? formatDateOnly(s.lsat.target.targetTestDate) : NR,
                ],
              ]}
            />
            <Table
              caption="Official LSAT attempts"
              head={["Date", "Status", "Score"]}
              empty="No official attempts entered."
              rows={(official ?? []).map((x) => ({
                key: x.id,
                cells: [
                  x.testDate ? formatDateOnly(x.testDate, { short: true }) : "No date",
                  x.isPlanned ? "Planned" : humanize(x.attemptStatus),
                  x.lsatScore ?? "—",
                ],
              }))}
            />
          </div>
        ) : null}
      </Section>

      <Section title="Saved schools" shared={Boolean(s.saved)}>
        <Table
          caption="Saved schools"
          head={["School", "Status"]}
          empty="No saved schools yet."
          rows={(s.saved ?? []).map((x) => ({ key: x.id, cells: [x.school, humanize(x.status)] }))}
        />
      </Section>

      <Section title="Applications and decisions" shared={Boolean(s.apps)}>
        <Table
          caption="Applications"
          head={["School", "Cycle", "Status", "Checklist", "Decision"]}
          empty="No applications yet."
          rows={(s.apps ?? []).map((a) => ({
            key: a.id,
            cells: [
              a.school,
              a.cycle,
              humanize(a.status),
              `${a.checklistDone} of ${a.checklistTotal}`,
              decisionText(a),
            ],
          }))}
        />
      </Section>

      <Section title="Deadlines" shared={Boolean(dl)}>
        {dl ? <DeadlineLists dl={dl} today={today} /> : null}
      </Section>

      <Section title="Progress counts" shared={Boolean(s.progress)}>
        {s.progress ? <ProgressRows p={s.progress} /> : null}
      </Section>

      <Section title="Shared essays" shared={s.essays.length > 0}>
        <Table
          caption="Shared essays"
          head={["Essay", "Status", "Latest version"]}
          empty=""
          rows={s.essays.map((e) => ({
            key: e.id,
            cells: [e.title, humanize(e.status), latestVersionText(e)],
          }))}
        />
      </Section>

      <Section title="Shared documents" shared={s.documents.length > 0}>
        <ul className="list-disc pl-5">
          {s.documents.map((d) => (
            <li key={d.id}>
              {d.title} ({humanize(d.kind)})
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Notes shared with the student" shared>
        {sharedNotes.length ? (
          <ul className="space-y-3">
            {sharedNotes.map((n) => (
              <li key={n.id}>
                <p className="t-meta">
                  {formatDayInZone(n.createdAt, tz)} · {NOTE_VISIBILITY[n.visibility]}
                </p>
                <p className="whitespace-pre-line">{n.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted">No notes shared with the student.</p>
        )}
        <p className="text-fg-muted mt-2 text-xs">
          Notes you keep private are left out of this printout.
        </p>
      </Section>
    </ReportFrame>
  );
}

function DeadlineLists({
  dl,
  today,
}: Readonly<{ dl: ReturnType<typeof deadlineAwareness>; today: string }>) {
  const row = (d: (typeof dl.upcoming)[number]) => ({
    key: d.id,
    cells: [d.title, formatDateOnly(d.dueDate), relativeLabel(d.dueDate, today)],
  });
  return (
    <div className="space-y-3">
      {dl.overdue.length ? (
        <div>
          <h3 className="font-semibold">Past due and not marked done</h3>
          <Table
            caption="Past-due deadlines"
            head={["Deadline", "Due", "When"]}
            empty=""
            rows={dl.overdue.map(row)}
          />
        </div>
      ) : null}
      <div>
        <h3 className="font-semibold">Open in the next 60 days</h3>
        <Table
          caption="Deadlines in the next 60 days"
          head={["Deadline", "Due", "When"]}
          empty="No open deadlines in the next 60 days."
          rows={dl.upcoming.map(row)}
        />
      </div>
      <p className="text-fg-muted text-xs">{dl.doneCount} deadline(s) marked done.</p>
    </div>
  );
}

/** Application readiness: where each application stands, what is due, and testing. */
export function ReadinessReport({
  s,
  advisorName,
  tz,
  today,
}: Readonly<{ s: StudentRecord; advisorName: string; tz: string; today: string }>) {
  const apps = s.apps ? applicationReadiness(s.apps) : null;
  const dl = s.deadlines ? deadlineAwareness(s.deadlines, today) : null;
  const stageLabel = {
    in_progress: "Not yet submitted",
    submitted: "Submitted",
    decided: "Decision recorded",
  };
  return (
    <ReportFrame kind="Application readiness" s={s} advisorName={advisorName} tz={tz}>
      <Section title="Applications" shared={Boolean(apps)}>
        {apps ? (
          <div className="space-y-2">
            <p>
              {apps.filter((a) => a.stage === "in_progress").length} not yet submitted ·{" "}
              {apps.filter((a) => a.stage === "submitted").length} submitted ·{" "}
              {apps.filter((a) => a.stage === "decided").length} with a decision recorded
            </p>
            <Table
              caption="Application readiness"
              head={["School", "Cycle", "Stage", "Status", "Checklist", "Submitted", "Decision"]}
              empty="No applications yet."
              rows={apps.map((a) => ({
                key: a.id,
                cells: [
                  a.school,
                  a.cycle,
                  stageLabel[a.stage],
                  humanize(a.status),
                  checklistText(a),
                  a.submittedOn ? formatDateOnly(a.submittedOn, { short: true }) : "—",
                  decisionText(a),
                ],
              }))}
            />
          </div>
        ) : null}
      </Section>

      <Section title="Deadlines" shared={Boolean(dl)}>
        {dl ? <DeadlineLists dl={dl} today={today} /> : null}
      </Section>

      <Section title="Testing" shared={Boolean(s.lsat)}>
        {s.lsat ? (
          <Rows
            rows={[
              ["Highest completed official LSAT", text(highestOfficialLsat(s.lsat.scores))],
              [
                "Planned or scheduled official tests",
                s.lsat.scores.filter(
                  (x) =>
                    x.test === "lsat" &&
                    x.attemptKind === "official" &&
                    (x.isPlanned || x.attemptStatus === "scheduled"),
                ).length,
              ],
              [
                "Target test date",
                s.lsat.target?.targetTestDate ? formatDateOnly(s.lsat.target.targetTestDate) : NR,
              ],
            ]}
          />
        ) : null}
      </Section>

      <Section
        title="Essays and overall progress"
        shared={Boolean(s.progress) || s.essays.length > 0}
      >
        <div className="space-y-3">
          {s.progress ? <ProgressRows p={s.progress} /> : null}
          {s.essays.length ? (
            <Table
              caption="Shared essays"
              head={["Essay", "Status", "Words"]}
              empty=""
              rows={s.essays.map((e) => ({
                key: e.id,
                cells: [e.title, humanize(e.status), wordsText(e)],
              }))}
            />
          ) : null}
        </div>
      </Section>
    </ReportFrame>
  );
}
