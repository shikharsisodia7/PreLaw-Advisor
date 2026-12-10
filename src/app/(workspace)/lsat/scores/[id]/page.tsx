import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { shortDate } from "@/lib/lsat/dates";
import { attemptFromForm, clock, sectionFromForm } from "@/lib/lsat/form";
import {
  ATTEMPT_KIND_HELP,
  ATTEMPT_KIND_LABELS,
  DIFFICULTY_LABELS,
  SECTION_LABELS,
  TEST_FORMAT_LABELS,
} from "@/lib/lsat/taxonomy";
import { MAX_SECTIONS } from "@/lib/lsat/validation";
import { deleteAttempt, deleteSection, saveAttempt, saveSection } from "@/server/actions/lsat";
import { backWith } from "@/server/forms";
import { loadAttempt } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { AttemptFields } from "@/components/lsat/attempt-fields";
import { SectionFields } from "@/components/lsat/section-fields";
import { KindBadge, StatusBadge } from "@/components/lsat/bits";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const user = await requireUser(`/lsat/scores/${id}`);
  return loadAttempt(user.id, id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id);
  if (!data) notFound();
  return {
    title: `${ATTEMPT_KIND_LABELS[data.attempt.attemptKind]} LSAT, ${shortDate(data.attempt.testDate)}`,
  };
}

type AttemptData = NonNullable<Awaited<ReturnType<typeof loadAttempt>>>;
type Attempt = AttemptData["attempt"];
type Section = AttemptData["sections"][number];

function sectionIdFrom(fd: FormData) {
  const sid = fd.get("sectionId");
  return typeof sid === "string" ? sid : "";
}

function nextOpenPosition(max: number, sections: Section[]) {
  const used = new Set(sections.map((s) => s.position));
  return Array.from({ length: max }, (_, i) => i + 1).find((n) => !used.has(n));
}

function timedText(timed: Attempt["timed"]) {
  if (timed === true) return "Timed";
  if (timed === false) return "Untimed";
  return "Not recorded";
}

function writingText(writingCompleted: Attempt["writingCompleted"]) {
  if (writingCompleted === true) return "Completed";
  if (writingCompleted === false) return "Not completed";
  return "Not recorded";
}

function verificationText(a: Attempt) {
  if (!a.verificationSource) return "Not recorded";
  const on = a.verifiedOn ? ` on ${shortDate(a.verifiedOn)}` : "";
  return `${a.verificationSource}${on}`;
}

function buildDetail(a: Attempt) {
  const detail: [string, React.ReactNode][] = [
    ["Status", <StatusBadge key="s" status={a.attemptStatus} />],
    ["Format", TEST_FORMAT_LABELS[a.testFormat]],
    ["Test name", a.testName ?? "Not recorded"],
    ["Source or provider", a.provider ?? "Not recorded"],
    ["Timed", timedText(a.timed)],
    ["Argumentative Writing", writingText(a.writingCompleted)],
  ];
  if (a.attemptKind === "official") detail.push(["Checked against", verificationText(a)]);
  return detail;
}

function formatNote(testFormat: Attempt["testFormat"]) {
  if (testFormat === "pre_2024_with_ar") {
    return "This attempt uses the earlier format, so Analytical Reasoning is available.";
  }
  if (testFormat === "current") {
    return "The current format has four sections and no Analytical Reasoning.";
  }
  return "To record an Analytical Reasoning section, set this attempt's format to the earlier format first.";
}

function ScoreCard({ a }: Readonly<{ a: Attempt }>) {
  return (
    <div className="border-border bg-surface rounded-lg border p-5">
      <p className="text-fg-muted text-xs font-semibold tracking-wide uppercase">Scaled score</p>
      <p className="num mt-1 text-5xl leading-none font-bold">{a.lsatScore ?? "—"}</p>
      <p className="mt-3">
        <KindBadge kind={a.attemptKind} />
      </p>
      {a.lsatScore === null ? (
        <p className="text-fg-muted mt-3 text-xs">
          {a.attemptStatus === "completed"
            ? "No score entered yet."
            : "Only completed attempts have a score."}
        </p>
      ) : null}
    </div>
  );
}

function SectionsTable({
  sections,
  onRemoveSection,
}: Readonly<{ sections: Section[]; onRemoveSection: (fd: FormData) => Promise<void> }>) {
  if (!sections.length) {
    return <p className="text-fg-muted text-sm">No sections recorded for this attempt.</p>;
  }
  return (
    <DataTable caption={`Sections recorded for this attempt (${sections.length})`}>
      <thead>
        <tr>
          <Th>#</Th>
          <Th>Section</Th>
          <Th className="text-right">Questions</Th>
          <Th className="text-right">Correct</Th>
          <Th className="text-right">Unanswered</Th>
          <Th className="text-right">Accuracy</Th>
          <Th className="text-right">Time</Th>
          <Th>Finished</Th>
          <Th>Difficulty</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {sections.map((s) => (
          <tr key={s.id}>
            <TdNum className="text-left">{s.position}</TdNum>
            <Td className="font-medium">{SECTION_LABELS[s.sectionType]}</Td>
            <TdNum>{s.questionCount ?? "—"}</TdNum>
            <TdNum>{s.correctCount ?? "—"}</TdNum>
            <TdNum>{s.unansweredCount ?? "—"}</TdNum>
            <TdNum>
              {s.questionCount && s.correctCount !== null
                ? `${Math.round((s.correctCount / s.questionCount) * 100)}%`
                : "—"}
            </TdNum>
            <TdNum className="whitespace-nowrap">
              {clock(s.timeSpentSeconds)}
              {s.timeLimitSeconds ? (
                <span className="text-fg-muted"> / {clock(s.timeLimitSeconds)}</span>
              ) : null}
            </TdNum>
            <Td>{s.completed ? "Yes" : "No"}</Td>
            <Td className="text-fg-muted">
              {s.difficulty ? DIFFICULTY_LABELS[s.difficulty] : "—"}
            </Td>
            <Td>
              <form action={onRemoveSection}>
                <input type="hidden" name="sectionId" value={s.id} />
                <ConfirmSubmit
                  variant="ghost"
                  message={`Remove section ${s.position} (${SECTION_LABELS[s.sectionType]})?`}
                >
                  Remove<span className="sr-only"> section {s.position}</span>
                </ConfirmSubmit>
              </form>
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export default async function AttemptPage({ params, searchParams }: Readonly<Props>) {
  const { id } = await params;
  const sp = await searchParams;
  const data = await load(id);
  if (!data) notFound();
  const { attempt: a, sections, journalCount } = data;
  const path = `/lsat/scores/${id}`;
  const max = MAX_SECTIONS[a.testFormat];
  const nextPos = nextOpenPosition(max, sections);

  async function onSave(fd: FormData) {
    "use server";
    backWith(path, await saveAttempt(attemptFromForm(fd, id)), "Attempt updated.");
  }
  async function onDelete() {
    "use server";
    const res = await deleteAttempt(id);
    if (res.ok) redirect(`/lsat/scores?ok=${encodeURIComponent("Attempt deleted.")}`);
    backWith(path, res);
  }
  async function onAddSection(fd: FormData) {
    "use server";
    backWith(path, await saveSection(sectionFromForm(fd, id)), "Section added.");
  }
  async function onEditSection(fd: FormData) {
    "use server";
    backWith(
      path,
      await saveSection(sectionFromForm(fd, id, sectionIdFrom(fd))),
      "Section updated.",
    );
  }
  async function onRemoveSection(fd: FormData) {
    "use server";
    backWith(path, await deleteSection(sectionIdFrom(fd)), "Section removed.");
  }

  const detail = buildDetail(a);

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center · Score history"
        title={
          <span className="inline-flex flex-wrap items-baseline gap-x-3">
            {shortDate(a.testDate)}
            <span className="text-fg-muted text-[0.6em] font-normal">
              {ATTEMPT_KIND_LABELS[a.attemptKind]} attempt
            </span>
          </span>
        }
        description={ATTEMPT_KIND_HELP[a.attemptKind]}
        actions={
          <ButtonLink href="/lsat/scores" variant="secondary">
            All attempts
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />

      <section
        aria-labelledby="summary-h"
        className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]"
      >
        <h2 id="summary-h" className="sr-only">
          Summary
        </h2>
        <ScoreCard a={a} />
        <dl className="divide-border border-border grid divide-y border-y sm:grid-cols-2 sm:divide-y-0">
          {detail.map(([k, v]) => (
            <div
              key={k}
              className="border-border flex justify-between gap-4 py-2.5 sm:border-b sm:pr-6"
            >
              <dt className="text-fg-muted text-sm">{k}</dt>
              <dd className="text-right text-sm font-medium">{v}</dd>
            </div>
          ))}
          {a.notes ? (
            <div className="py-2.5 sm:col-span-2">
              <dt className="text-fg-muted text-sm">Notes</dt>
              <dd className="mt-1 text-sm whitespace-pre-wrap">{a.notes}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <WorkspaceSection
        id="sections"
        title="Section results"
        description="Only what you enter is shown. Section scores are never estimated or derived."
        action={
          journalCount ? (
            <Link href="/lsat/journal" className="link">
              {journalCount} journal entr{journalCount === 1 ? "y" : "ies"} for this attempt
            </Link>
          ) : null
        }
      >
        <SectionsTable sections={sections} onRemoveSection={onRemoveSection} />

        {sections.length ? (
          <div className="mt-6 space-y-2">
            <h3 className="font-sans text-sm font-bold">Edit a section</h3>
            {sections.map((s) => (
              <details key={s.id} className="border-border bg-surface rounded-md border">
                <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold">
                  Section {s.position}: {SECTION_LABELS[s.sectionType]}
                </summary>
                <form action={onEditSection} className="space-y-3 px-4 pb-4">
                  <input type="hidden" name="sectionId" value={s.id} />
                  <SectionFields format={a.testFormat} s={s} prefix={`s-${s.id}`} />
                  <SubmitButton variant="secondary" size="sm">
                    Save section {s.position}
                  </SubmitButton>
                </form>
              </details>
            ))}
          </div>
        ) : null}

        <div className="mt-8">
          <h3 className="font-sans text-sm font-bold">Add a section</h3>
          {nextPos ? (
            <form action={onAddSection} className="mt-3 space-y-3">
              <SectionFields format={a.testFormat} prefix="new-section" defaultPosition={nextPos} />
              <p className="text-fg-muted text-xs">{formatNote(a.testFormat)}</p>
              <SubmitButton variant="secondary">Add section</SubmitButton>
            </form>
          ) : (
            <p className="text-fg-muted mt-2 text-sm">
              All {max} positions for this format are filled. Remove a section to add another.
            </p>
          )}
        </div>
      </WorkspaceSection>

      <WorkspaceSection id="edit" title="Edit this attempt">
        <form action={onSave} className="space-y-4">
          <AttemptFields a={a} today={todayIn()} prefix="edit" />
          <SubmitButton>Save changes</SubmitButton>
        </form>
      </WorkspaceSection>

      <WorkspaceSection id="delete" title="Delete this attempt">
        <p className="text-fg-muted mb-3 text-sm">
          Deleting removes the attempt and its section results. Journal entries and study sessions
          linked to it are kept, without the link.
        </p>
        <form action={onDelete}>
          <ConfirmSubmit message="Delete this attempt and its section results? This cannot be undone.">
            Delete attempt
          </ConfirmSubmit>
        </form>
      </WorkspaceSection>
    </div>
  );
}
