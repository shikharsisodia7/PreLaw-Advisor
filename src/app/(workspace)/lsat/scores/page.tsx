import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { isIsoDate, shortDate } from "@/lib/lsat/dates";
import { attemptFromForm, one, qs } from "@/lib/lsat/form";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_KINDS,
  ATTEMPT_STATUS_LABELS,
  ATTEMPT_STATUSES,
  TEST_FORMAT_SHORT,
  TEST_FORMATS,
} from "@/lib/lsat/taxonomy";
import { compareAttempts, summarizeKind } from "@/lib/lsat/stats";
import { saveAttempt } from "@/server/actions/lsat";
import { backWith } from "@/server/forms";
import { loadAttemptsAndSections, toStat } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { AttemptFields } from "@/components/lsat/attempt-fields";
import { FilterBox, KeyFigure, KeyFigures, KindBadge, StatusBadge } from "@/components/lsat/bits";

export const metadata: Metadata = { title: "LSAT scores" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

async function onAdd(fd: FormData) {
  "use server";
  const res = await saveAttempt(attemptFromForm(fd));
  if (res.ok) redirect(`/lsat/scores/${res.data.id}?ok=${encodeURIComponent("Attempt added.")}`);
  backWith("/lsat/scores", res);
}

type Loaded = Awaited<ReturnType<typeof loadAttemptsAndSections>>;
type Attempt = Loaded["attempts"][number];
type KindSummary = ReturnType<typeof summarizeKind>;
type Filters = { kind: string; format: string; status: string; from: string; to: string };
type SortOrder = "asc" | "desc";

function pickAllowed(allowed: readonly string[], v: string | undefined) {
  return allowed.includes(v ?? "") ? v! : "";
}

function parseScoreFilters(sp: SP) {
  return {
    kind: pickAllowed(ATTEMPT_KINDS, one(sp.kind)),
    format: pickAllowed(TEST_FORMATS, one(sp.format)),
    status: pickAllowed(ATTEMPT_STATUSES, one(sp.status)),
    from: isIsoDate(one(sp.from)) ? one(sp.from)! : "",
    to: isIsoDate(one(sp.to)) ? one(sp.to)! : "",
    sort: (one(sp.sort) === "asc" ? "asc" : "desc") as SortOrder,
  };
}

function countSections(sections: Loaded["sections"]) {
  const sectionCount = new Map<string, number>();
  for (const s of sections)
    sectionCount.set(s.testScoreId, (sectionCount.get(s.testScoreId) ?? 0) + 1);
  return sectionCount;
}

function matchesFilters(a: Attempt, { kind, format, status, from, to }: Filters) {
  return (
    (!kind || a.attemptKind === kind) &&
    (!format || a.testFormat === format) &&
    (!status || a.attemptStatus === status) &&
    (!from || (a.testDate !== null && a.testDate >= from)) &&
    (!to || (a.testDate !== null && a.testDate <= to))
  );
}

function timedLabel(timed: boolean | null) {
  if (timed === true) return "Timed";
  if (timed === false) return "Untimed";
  return "—";
}

function ScoreSummary({
  official,
  practice,
  scheduled,
}: Readonly<{ official: KindSummary; practice: KindSummary; scheduled: Attempt[] }>) {
  return (
    <KeyFigures label="Score summary">
      <KeyFigure
        label="Highest official"
        source="official"
        value={official.highest}
        sub={`${official.count} scored official attempt${official.count === 1 ? "" : "s"}`}
      />
      <KeyFigure
        label="Latest official"
        source="official"
        value={official.latest?.score ?? null}
        sub={official.latest ? shortDate(official.latest.date) : "No dated official score"}
      />
      <KeyFigure
        label="Latest practice"
        source="practice"
        value={practice.latest?.score ?? null}
        sub={
          practice.latest
            ? `${shortDate(practice.latest.date)} · highest ${practice.highest}`
            : "No dated practice score"
        }
      />
      <KeyFigure
        label="Scheduled tests"
        value={scheduled.length}
        sub={scheduled.length ? `Next ${shortDate(scheduled[0]!.testDate)}` : "None scheduled"}
      />
    </KeyFigures>
  );
}

function AttemptsTable({
  rows,
  sort,
  base,
  sectionCount,
  today,
}: Readonly<{
  rows: Attempt[];
  sort: SortOrder;
  base: Filters;
  sectionCount: Map<string, number>;
  today: string;
}>) {
  return (
    <DataTable caption="Your LSAT attempts" captionHidden>
      <thead>
        <tr>
          <Th aria-sort={sort === "asc" ? "ascending" : "descending"}>
            <Link
              href={`/lsat/scores${qs({ ...base, sort: sort === "asc" ? null : "asc" })}`}
              className="hover:text-fg inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              Date<span aria-hidden>{sort === "asc" ? "↑" : "↓"}</span>
              <span className="sr-only">
                , sorted {sort === "asc" ? "oldest first" : "newest first"}. Change order.
              </span>
            </Link>
          </Th>
          <Th>Kind</Th>
          <Th className="text-right">Score</Th>
          <Th>Status</Th>
          <Th>Format</Th>
          <Th>Test</Th>
          <Th>Timed</Th>
          <Th className="text-right">Sections</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id} className="hover:bg-surface-muted">
            <Td className="whitespace-nowrap">
              <Link href={`/lsat/scores/${a.id}`} className="link font-semibold">
                {shortDate(a.testDate)}
              </Link>
            </Td>
            <Td>
              <KindBadge kind={a.attemptKind} />
            </Td>
            <TdNum className="font-semibold">{a.lsatScore ?? "—"}</TdNum>
            <Td>
              <StatusBadge status={a.attemptStatus} />
              {a.attemptStatus === "scheduled" && a.testDate && a.testDate < today ? (
                <span className="text-warning mt-1 block text-xs">Date passed: update</span>
              ) : null}
            </Td>
            <Td className="text-fg-muted">{TEST_FORMAT_SHORT[a.testFormat]}</Td>
            <Td>{a.testName ?? <span className="text-fg-muted">—</span>}</Td>
            <Td className="text-fg-muted">{timedLabel(a.timed)}</Td>
            <TdNum>{sectionCount.get(a.id) ?? 0}</TdNum>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function AttemptsResults({
  total,
  rows,
  sort,
  base,
  sectionCount,
  today,
}: Readonly<{
  total: number;
  rows: Attempt[];
  sort: SortOrder;
  base: Filters;
  sectionCount: Map<string, number>;
  today: string;
}>) {
  if (total === 0) {
    return (
      <EmptyState
        title="No attempts yet"
        action={<ButtonLink href="#add">Add your first attempt</ButtonLink>}
      >
        Record a diagnostic or practice test to start your history. Official scores you added on
        your profile appear here too.
      </EmptyState>
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No attempts match these filters"
        action={
          <ButtonLink href="/lsat/scores" variant="secondary">
            Clear filters
          </ButtonLink>
        }
      />
    );
  }
  return (
    <AttemptsTable rows={rows} sort={sort} base={base} sectionCount={sectionCount} today={today} />
  );
}

export default async function ScoresPage({
  searchParams,
}: Readonly<{ searchParams: Promise<SP> }>) {
  const sp = await searchParams;
  const user = await requireUser("/lsat/scores");
  const today = todayIn();
  const { kind, format, status, from, to, sort } = parseScoreFilters(sp);

  const { attempts, sections } = await loadAttemptsAndSections(user.id);
  const sectionCount = countSections(sections);
  const base = { kind, format, status, from, to };

  const filtered = attempts.filter((a) => matchesFilters(a, base));
  const rows = [...filtered].sort((x, y) => {
    const c = compareAttempts(toStat(x), toStat(y));
    return sort === "asc" ? c : -c;
  });
  const filtering = !!(kind || format || status || from || to);
  const stats = attempts.map(toStat);
  const official = summarizeKind(stats, "official");
  const practice = summarizeKind(stats, "practice");
  const scheduled = attempts.filter(
    (a) => a.attemptStatus === "scheduled" && a.testDate && a.testDate >= today,
  );
  const shownSuffix = filtering ? `, ${rows.length} shown` : "";

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="Score history"
        description="Every attempt you record: official tests, practice tests, diagnostics and simulated tests. Scores are what you enter; nothing is imported from LSAC."
        actions={
          <>
            <ButtonLink href="#add">Add an attempt</ButtonLink>
            <a href="/api/lsat/export" className={buttonClass("secondary")} download>
              Download CSV
            </a>
          </>
        }
      />
      <FlashMessage sp={sp} />

      {attempts.length ? (
        <ScoreSummary official={official} practice={practice} scheduled={scheduled} />
      ) : null}

      <WorkspaceSection
        id="history"
        title="Attempts"
        description={`${attempts.length} recorded${shownSuffix}`}
      >
        {attempts.length ? (
          <FilterBox>
            <form
              method="get"
              aria-label="Filter attempts"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:items-end xl:grid-cols-6"
            >
              <Field label="Kind" htmlFor="f-kind">
                <Select id="f-kind" name="kind" defaultValue={kind}>
                  <option value="">All kinds</option>
                  {ATTEMPT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {ATTEMPT_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Format" htmlFor="f-format">
                <Select id="f-format" name="format" defaultValue={format}>
                  <option value="">All formats</option>
                  {TEST_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {TEST_FORMAT_SHORT[f]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status" htmlFor="f-status">
                <Select id="f-status" name="status" defaultValue={status}>
                  <option value="">All statuses</option>
                  {ATTEMPT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {ATTEMPT_STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="From" htmlFor="f-from">
                <Input id="f-from" name="from" type="date" defaultValue={from} />
              </Field>
              <Field label="To" htmlFor="f-to">
                <Input id="f-to" name="to" type="date" defaultValue={to} />
              </Field>
              <input type="hidden" name="sort" value={sort} />
              <div className="col-span-2 flex gap-2 sm:col-span-1">
                <button type="submit" className={buttonClass("secondary")}>
                  Apply filters
                </button>
                {filtering ? (
                  <Link
                    href={`/lsat/scores${qs({ sort: sort === "asc" ? "asc" : null })}`}
                    className={buttonClass("ghost")}
                  >
                    Clear
                  </Link>
                ) : null}
              </div>
            </form>
          </FilterBox>
        ) : null}

        <AttemptsResults
          total={attempts.length}
          rows={rows}
          sort={sort}
          base={base}
          sectionCount={sectionCount}
          today={today}
        />
      </WorkspaceSection>

      <WorkspaceSection
        id="add"
        title="Add an attempt"
        description="After saving, you can add section-by-section results."
      >
        <FilterBox className="mb-0 sm:p-5">
          <form action={onAdd} className="space-y-4">
            <AttemptFields today={today} prefix="new" />
            <SubmitButton>Save attempt</SubmitButton>
          </form>
        </FilterBox>
      </WorkspaceSection>
    </div>
  );
}
