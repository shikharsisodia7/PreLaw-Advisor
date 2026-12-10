import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, NotebookPen } from "lucide-react";
import { notFound } from "next/navigation";
import { formatDateOnly, DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { STATES } from "@/lib/geo";
import { humanize } from "@/lib/status";
import { careerSettingLabel } from "@/lib/taxonomy/career-settings";
import { NOTE_VISIBILITY } from "@/lib/advising/labels";
import { formatDayInZone, formatInZone } from "@/lib/advising/time";
import { addNote, deleteNote, setNoteVisibility } from "@/server/actions/advising";
import { getAdvisorStudent, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { DefinitionList, NotShared, ScopeChips } from "@/components/advising/advising-ui";
import { PortalHeaderCard } from "@/components/advising/portal-header";
import { Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";

export const metadata: Metadata = { title: "Student" };
export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{1,200}$/;
const NR = <span className="text-fg-muted">Not reported</span>;
const text = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? NR : String(v);

async function onAddNote(fd: FormData) {
  "use server";
  const studentId = str(fd, "studentId");
  const res = await addNote({
    studentId,
    body: str(fd, "body"),
    visibility:
      str(fd, "visibility") === "shared_with_student" ? "shared_with_student" : "advisor_only",
  });
  backWith(`/advisor-portal/students/${encodeURIComponent(studentId)}`, res, "Note saved.");
}
async function onNoteVisibility(fd: FormData) {
  "use server";
  const res = await setNoteVisibility({
    id: str(fd, "id"),
    visibility:
      str(fd, "visibility") === "shared_with_student" ? "shared_with_student" : "advisor_only",
  });
  backWith(
    `/advisor-portal/students/${encodeURIComponent(str(fd, "studentId"))}`,
    res,
    "Note updated.",
  );
}
async function onDeleteNote(fd: FormData) {
  "use server";
  const res = await deleteNote({ id: str(fd, "id") });
  backWith(
    `/advisor-portal/students/${encodeURIComponent(str(fd, "studentId"))}`,
    res,
    "Note deleted.",
  );
}

export default async function AdvisorStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id: raw }, sp] = await Promise.all([params, searchParams]);
  const studentId = decodeURIComponent(raw);
  if (!ID.test(studentId)) notFound();
  const { user } = await requireAdvisorPage(`/advisor-portal/students/${raw}`);
  const s = await getAdvisorStudent(user.id, studentId);
  if (!s) notFound();
  const tz = DEFAULT_TIME_ZONE;
  const name = s.student?.name ?? "Student";
  const official =
    s.lsat?.scores.filter((x) => x.test === "lsat" && x.attemptKind === "official") ?? [];
  const practice =
    s.lsat?.scores.filter((x) => x.test === "lsat" && x.attemptKind !== "official") ?? [];
  const otherTests = s.lsat?.scores.filter((x) => x.test !== "lsat") ?? [];

  const sinceOf = (scope: string) => {
    const dates = s.grants.filter((g) => g.scope === scope).map((g) => g.grantedAt.getTime());
    return dates.length ? new Date(Math.min(...dates)) : null;
  };
  const SECTIONS: { id: string; label: string; scope: string | null }[] = [
    { id: "profile", label: "Profile", scope: "profile" },
    { id: "lsat", label: "LSAT history", scope: "lsat" },
    { id: "saved", label: "Saved schools", scope: "saved_schools" },
    { id: "applications", label: "Applications and decisions", scope: "applications" },
    { id: "deadlines", label: "Deadlines", scope: "deadlines" },
    { id: "progress", label: "Progress counts", scope: "progress" },
    { id: "essays", label: "Shared essays", scope: "essay" },
    { id: "documents", label: "Shared documents", scope: "document" },
    { id: "notes", label: "Your advising notes", scope: null },
  ];
  const sharedCount = SECTIONS.filter((x) => x.scope && sinceOf(x.scope)).length;
  const shareBadge = (scope: string) => {
    const since = sinceOf(scope);
    return since ? (
      <Badge tone="success" icon={<Eye className="h-3.5 w-3.5" aria-hidden />}>
        Shared since {formatDayInZone(since, tz)}
      </Badge>
    ) : (
      <Badge icon={<EyeOff className="h-3.5 w-3.5" aria-hidden />}>Not shared</Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/advisor-portal/students"
          className="text-fg-muted hover:text-primary mb-3 inline-flex items-center gap-1.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All students
        </Link>
        <PortalHeaderCard
          eyebrow="Advisor Portal · Student record"
          title={name}
          aside={
            <div>
              <p className="text-sm font-semibold">Shared with you</p>
              <p className="mt-1 text-[0.9375rem]">
                <span className="num text-[1.75rem] leading-none font-bold">{sharedCount}</span>
                <span className="text-fg-muted"> of {SECTIONS.length - 1} sections</span>
              </p>
              <div className="mt-3">
                <ScopeChips scopes={s.grants.map((g) => g.scope)} />
              </div>
            </div>
          }
        >
          <p className="break-words">
            {s.student?.email} · connected since{" "}
            {formatDayInZone(s.relationship.respondedAt ?? s.relationship.createdAt, tz)}
          </p>
          <p className="mt-2">
            Read only: you cannot change this student&rsquo;s records. You see only what they chose
            to share, and anything they revoke disappears from this page at once.
          </p>
        </PortalHeaderCard>
      </div>
      <FlashMessage sp={sp} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav
          aria-label="Sections of this record"
          className="min-w-0 lg:sticky lg:top-44 lg:max-h-[calc(100dvh-12rem)] lg:self-start lg:overflow-y-auto"
        >
          <ul className="bg-surface border-border relative flex gap-1 overflow-x-auto rounded-lg border p-1.5 lg:block lg:space-y-0.5 lg:p-2">
            {SECTIONS.map((x) => {
              const shared = x.scope ? Boolean(sinceOf(x.scope)) : true;
              return (
                <li key={x.id} className="shrink-0">
                  <a
                    href={`#${x.id}`}
                    className="text-fg hover:bg-band flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap lg:whitespace-normal"
                  >
                    {x.scope ? (
                      shared ? (
                        <Eye className="text-success h-4 w-4 shrink-0" aria-hidden />
                      ) : (
                        <EyeOff className="text-fg-muted h-4 w-4 shrink-0" aria-hidden />
                      )
                    ) : (
                      <NotebookPen className="text-fg-muted h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span className={shared ? "font-semibold" : "text-fg-muted"}>{x.label}</span>
                    {x.scope ? (
                      <span className="sr-only">{shared ? " (shared)" : " (not shared)"}</span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6">
          <Panel id="profile" title="Profile" action={shareBadge("profile")}>
            {s.profile ? (
              s.profile.profile ? (
                <DefinitionList
                  rows={[
                    ["Name on profile", text(s.profile.profile.fullName)],
                    ["Undergraduate institution", text(s.profile.profile.undergraduateInstitution)],
                    ["Graduation year", text(s.profile.profile.graduationYear)],
                    [
                      "Majors and minors",
                      s.profile.majors.length
                        ? s.profile.majors
                            .map(
                              (m) =>
                                `${m.customName ?? m.cipTitle ?? m.originalText ?? "—"} (${humanize(m.kind)})`,
                            )
                            .join("; ")
                        : text(s.profile.profile.undergraduateMajor),
                    ],
                    ["LSAC CAS GPA", text(s.profile.profile.casGpa?.toFixed(2))],
                    ["Self-reported GPA", text(s.profile.profile.selfReportedGpa?.toFixed(2))],
                    [
                      "Preferred regions",
                      s.profile.profile.preferredRegions.length
                        ? s.profile.profile.preferredRegions.join(", ")
                        : NR,
                    ],
                    [
                      "Preferred states",
                      s.profile.profile.preferredStates.length
                        ? s.profile.profile.preferredStates
                            .map((c) => STATES[c as keyof typeof STATES] ?? c)
                            .join(", ")
                        : NR,
                    ],
                    [
                      "Areas of law of interest",
                      s.profile.areas.length ? s.profile.areas.join(", ") : NR,
                    ],
                    [
                      "Career settings",
                      s.profile.profile.careerSettings.length
                        ? s.profile.profile.careerSettings.map(careerSettingLabel).join(", ")
                        : NR,
                    ],
                    [
                      "Program format",
                      s.profile.profile.formatPreferences.length
                        ? s.profile.profile.formatPreferences.map(humanize).join(", ")
                        : NR,
                    ],
                    ["Desired start year", text(s.profile.profile.desiredStartYear)],
                    [
                      "Estimated annual budget",
                      s.profile.profile.annualBudget !== null
                        ? `$${s.profile.profile.annualBudget.toLocaleString("en-US")}`
                        : NR,
                    ],
                  ]}
                />
              ) : (
                <p className="text-fg-muted text-sm">
                  The student shares their profile but has not filled it in yet.
                </p>
              )
            ) : (
              <NotShared what="Their applicant profile" />
            )}
          </Panel>

          <Panel
            id="lsat"
            title="LSAT history"
            description="Entered by the student; not verified with LSAC."
            action={shareBadge("lsat")}
          >
            {s.lsat ? (
              <div className="space-y-6">
                <p className="text-sm">
                  Target score: {text(s.lsat.target?.targetScore)} · Target test date:{" "}
                  {s.lsat.target?.targetTestDate
                    ? formatDateOnly(s.lsat.target.targetTestDate)
                    : NR}
                </p>
                {[
                  ["Official LSAT attempts", official],
                  ["Practice, diagnostic and simulated tests", practice],
                ].map(([title, rows]) => (
                  <DataTable key={title as string} caption={title as string}>
                    <thead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Kind</Th>
                        <Th>Status</Th>
                        <Th className="text-right">Score</Th>
                        <Th>Test</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rows as typeof official).length ? (
                        (rows as typeof official).map((x) => (
                          <tr key={x.id}>
                            <Td className="whitespace-nowrap">
                              {x.testDate ? formatDateOnly(x.testDate, { short: true }) : "No date"}
                            </Td>
                            <Td>{humanize(x.attemptKind)}</Td>
                            <Td>{x.isPlanned ? "Planned" : humanize(x.attemptStatus)}</Td>
                            <TdNum>{x.lsatScore ?? "—"}</TdNum>
                            <Td>{[x.provider, x.testName].filter(Boolean).join(" · ") || "—"}</Td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <Td colSpan={5} className="text-fg-muted">
                            None entered.
                          </Td>
                        </tr>
                      )}
                    </tbody>
                  </DataTable>
                ))}
                {otherTests.length ? (
                  <DataTable caption="GRE and MPRE">
                    <thead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Test</Th>
                        <Th>Scores</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {otherTests.map((x) => (
                        <tr key={x.id}>
                          <Td>
                            {x.testDate ? formatDateOnly(x.testDate, { short: true }) : "No date"}
                          </Td>
                          <Td>{x.test.toUpperCase()}</Td>
                          <Td>
                            {x.isPlanned
                              ? "Planned"
                              : x.test === "gre"
                                ? `Verbal ${x.greVerbal ?? "—"} · Quantitative ${x.greQuant ?? "—"} · Writing ${x.greWriting ?? "—"}`
                                : `MPRE ${x.mpreScore ?? "—"}`}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                ) : null}
              </div>
            ) : (
              <NotShared what="Their LSAT history" />
            )}
          </Panel>

          <Panel id="saved" title="Saved schools" action={shareBadge("saved_schools")}>
            {s.saved ? (
              s.saved.length ? (
                <ul className="divide-border border-border divide-y border-y text-sm">
                  {s.saved.map((x) => (
                    <li key={x.id} className="flex justify-between gap-3 py-2">
                      <span>{x.school}</span>
                      <Badge>{humanize(x.status)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-muted text-sm">No saved schools yet.</p>
              )
            ) : (
              <NotShared what="Their saved schools" />
            )}
          </Panel>

          <Panel
            id="applications"
            title="Applications and decisions"
            action={shareBadge("applications")}
          >
            {s.apps ? (
              s.apps.length ? (
                <DataTable caption="Applications">
                  <thead>
                    <tr>
                      <Th>School</Th>
                      <Th>Cycle</Th>
                      <Th>Status</Th>
                      <Th>Submitted</Th>
                      <Th>Decision</Th>
                      <Th className="text-right">Checklist</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.apps.map((a) => (
                      <tr key={a.id}>
                        <Td>
                          {a.school}
                          <div className="t-meta">
                            {humanize(a.track)}
                            {a.earlyDecision ? " · Early decision" : ""}
                          </div>
                        </Td>
                        <Td>{a.cycle}</Td>
                        <Td>{humanize(a.status)}</Td>
                        <Td className="whitespace-nowrap">
                          {a.submittedOn ? formatDateOnly(a.submittedOn, { short: true }) : "—"}
                        </Td>
                        <Td>
                          {a.decision
                            ? `${humanize(a.decision.outcome)}${a.decision.decisionDate ? ` (${formatDateOnly(a.decision.decisionDate, { short: true })})` : ""}`
                            : "—"}
                        </Td>
                        <TdNum>
                          {a.checklistDone} of {a.checklistTotal}
                        </TdNum>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              ) : (
                <p className="text-fg-muted text-sm">No applications yet.</p>
              )
            ) : (
              <NotShared what="Their applications and decisions" />
            )}
          </Panel>

          <Panel id="deadlines" title="Deadlines" action={shareBadge("deadlines")}>
            {s.deadlines ? (
              s.deadlines.length ? (
                <ul className="divide-border border-border divide-y border-y text-sm">
                  {s.deadlines.map((x) => (
                    <li key={x.id} className="flex flex-wrap justify-between gap-3 py-2">
                      <span>{x.title}</span>
                      <span className="t-meta">
                        {formatDateOnly(x.dueDate)} · {x.completedAt ? "Done" : "Open"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-muted text-sm">No deadlines yet.</p>
              )
            ) : (
              <NotShared what="Their deadlines" />
            )}
          </Panel>

          <Panel
            id="progress"
            title="Progress counts"
            description="Counts only."
            action={shareBadge("progress")}
          >
            {s.progress ? (
              <DefinitionList
                rows={[
                  ["Applications", s.progress.applications],
                  ["Submitted or further along", s.progress.submitted],
                  ["Decisions recorded", s.progress.decided],
                  [
                    "Checklist items done",
                    `${s.progress.checklist_done} of ${s.progress.checklist_total}`,
                  ],
                  [
                    "Essays (final)",
                    `${s.progress.essays_total} (${s.progress.essays_final} final)`,
                  ],
                  ["Open deadlines in the next 30 days", s.progress.deadlines_next_30],
                ]}
              />
            ) : (
              <NotShared what="Their progress counts" />
            )}
          </Panel>

          <Panel
            id="essays"
            title="Shared essays"
            description="Latest saved version, read only."
            action={shareBadge("essay")}
          >
            {s.essays.length ? (
              <div className="space-y-6">
                {s.essays.map((e) => (
                  <article
                    key={e.id}
                    aria-labelledby={`essay-${e.id}`}
                    className="border-border border-t pt-4"
                  >
                    <h3 id={`essay-${e.id}`} className="t-h3 text-lg">
                      {e.title} <Badge>{humanize(e.status)}</Badge>
                    </h3>
                    {e.promptText ? (
                      <p className="text-fg-muted mt-1 text-sm whitespace-pre-line">
                        Prompt: {e.promptText}
                      </p>
                    ) : null}
                    {e.latest ? (
                      <>
                        <p className="t-meta mt-2">
                          Version {e.latest.versionNumber} · {e.latest.wordCount} words
                          {e.wordLimit ? ` (limit ${e.wordLimit})` : ""} · saved{" "}
                          {formatInZone(e.latest.createdAt, tz)}
                        </p>
                        <div className="border-border bg-surface mt-2 max-h-[32rem] overflow-auto rounded-md border p-4 text-[0.9375rem] leading-relaxed whitespace-pre-wrap">
                          {e.latest.content}
                        </div>
                      </>
                    ) : (
                      <p className="text-fg-muted mt-2 text-sm">No saved version yet.</p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <NotShared what="An essay" />
            )}
          </Panel>

          <Panel
            id="documents"
            title="Shared documents"
            description="Download links expire after one minute and stop working if the student revokes access."
            action={shareBadge("document")}
          >
            {s.documents.length ? (
              <ul className="divide-border border-border divide-y border-y text-sm">
                {s.documents.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <span>
                      {d.title}{" "}
                      <span className="text-fg-muted">
                        ({humanize(d.kind)}, {Math.ceil(d.byteSize / 1024)} KB)
                      </span>
                    </span>
                    <a className="link" href={`/api/documents/${d.id}/download`}>
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <NotShared what="A document" />
            )}
          </Panel>

          <Panel
            id="notes"
            title="Advising notes"
            description="Notes are yours. A note marked shared is visible to the student under Advising → Advising resources."
          >
            <form action={onAddNote} className="grid max-w-3xl gap-3">
              <input type="hidden" name="studentId" value={studentId} />
              <Field label="New note" htmlFor="body" required hint="Up to 5,000 characters.">
                <Textarea id="body" name="body" required maxLength={5000} rows={4} />
              </Field>
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Who can see it" htmlFor="visibility">
                  <Select id="visibility" name="visibility" defaultValue="advisor_only">
                    <option value="advisor_only">{NOTE_VISIBILITY.advisor_only}</option>
                    <option value="shared_with_student">
                      {NOTE_VISIBILITY.shared_with_student}
                    </option>
                  </Select>
                </Field>
                <SubmitButton variant="secondary">Save note</SubmitButton>
              </div>
            </form>
            {s.notes.length ? (
              <ul className="divide-border border-border mt-6 divide-y border-y">
                {s.notes.map((n) => (
                  <li key={n.id} className="grid gap-2 py-3 text-sm md:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <p className="t-meta">
                        {formatInZone(n.createdAt, tz)} ·{" "}
                        <Badge tone={n.visibility === "shared_with_student" ? "info" : "neutral"}>
                          {NOTE_VISIBILITY[n.visibility]}
                        </Badge>
                      </p>
                      <p className="mt-1 whitespace-pre-line">{n.body}</p>
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                      <form action={onNoteVisibility}>
                        <input type="hidden" name="studentId" value={studentId} />
                        <input type="hidden" name="id" value={n.id} />
                        <input
                          type="hidden"
                          name="visibility"
                          value={
                            n.visibility === "shared_with_student"
                              ? "advisor_only"
                              : "shared_with_student"
                          }
                        />
                        <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                          {n.visibility === "shared_with_student"
                            ? "Make private"
                            : "Share with student"}
                        </SubmitButton>
                      </form>
                      <form action={onDeleteNote}>
                        <input type="hidden" name="studentId" value={studentId} />
                        <input type="hidden" name="id" value={n.id} />
                        <ConfirmSubmit message="Delete this note?">Delete</ConfirmSubmit>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted mt-4 text-sm">No notes yet.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
