import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { shortDate } from "@/lib/lsat/dates";
import { clock } from "@/lib/lsat/form";
import { fmt, summarizeAllKinds } from "@/lib/lsat/stats";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_STATUS_LABELS,
  SECTION_LABELS,
  TEST_FORMAT_SHORT,
} from "@/lib/lsat/taxonomy";
import { type AttemptRow, loadAttemptsAndSections, loadTarget, toStat } from "@/server/lsat";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { buttonClass } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { PrintButton } from "@/components/lsat/print-button";

export const metadata: Metadata = { title: "LSAT history report" };
export const dynamic = "force-dynamic";

/*
 * Printing shows only the report: everything else on the page (site header, workspace
 * navigation, footer, these buttons) is hidden by the print rules below.
 */
const PRINT_CSS = `
@media print {
  @page { margin: 14mm; }
  body *:not(:has(#lsat-report)):not(#lsat-report):not(#lsat-report *) { display: none !important; }
  body *:has(#lsat-report) {
    padding: 0 !important; margin: 0 !important; border: 0 !important;
    background: none !important; box-shadow: none !important; max-width: none !important;
  }
  #lsat-report table { min-width: 0 !important; font-size: 10pt; }
  #lsat-report .overflow-x-auto { overflow: visible !important; }
  #lsat-report tr { break-inside: avoid; }
  .no-print { display: none !important; }
}`;

function timedLabel(timed: boolean | null): string {
  if (timed === true) return "Timed";
  if (timed === false) return "Untimed";
  return "—";
}

function AttemptTable({ rows, caption }: Readonly<{ rows: AttemptRow[]; caption: string }>) {
  return (
    <DataTable caption={caption}>
      <thead>
        <tr>
          <Th>Date</Th>
          <Th>Kind</Th>
          <Th>Status</Th>
          <Th className="text-right">Score</Th>
          <Th>Format</Th>
          <Th>Test</Th>
          <Th>Timed</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id}>
            <Td className="whitespace-nowrap">{shortDate(a.testDate)}</Td>
            <Td>{ATTEMPT_KIND_LABELS[a.attemptKind]}</Td>
            <Td>{ATTEMPT_STATUS_LABELS[a.attemptStatus]}</Td>
            <TdNum className="font-semibold">{a.lsatScore ?? "—"}</TdNum>
            <Td>{TEST_FORMAT_SHORT[a.testFormat]}</Td>
            <Td>{a.testName ?? "—"}</Td>
            <Td>{timedLabel(a.timed)}</Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export default async function ReportPage() {
  const user = await requireUser("/lsat/report");
  const today = todayIn();
  const [{ attempts, sections }, target] = await Promise.all([
    loadAttemptsAndSections(user.id),
    loadTarget(user.id),
  ]);
  const summaries = summarizeAllKinds(attempts.map(toStat));
  const official = attempts.filter((a) => a.attemptKind === "official");
  const other = attempts.filter((a) => a.attemptKind !== "official");
  const attemptById = new Map(attempts.map((a) => [a.id, a]));
  const orderedSections = [...sections].sort((x, y) => {
    const ax = attempts.indexOf(attemptById.get(x.testScoreId)!);
    const ay = attempts.indexOf(attemptById.get(y.testScoreId)!);
    return ax - ay || x.position - y.position;
  });

  return (
    <div className="space-y-8">
      <style>{PRINT_CSS}</style>
      <div className="no-print">
        <WorkspaceHeader
          section="LSAT Center"
          title="History report"
          description="A print-friendly record of everything you entered. Use your browser's print dialog to print it or save it as a PDF."
          actions={
            <>
              <PrintButton />
              <a href="/api/lsat/export" className={buttonClass("secondary")} download>
                Download CSV
              </a>
            </>
          }
        />
      </div>

      <article
        id="lsat-report"
        className="bg-surface border-border space-y-8 rounded-lg border p-6 print:border-0 print:p-0"
      >
        <header className="border-rule border-b-2 pb-4">
          <p className="t-eyebrow text-fg-muted">PreLaw Advisor · LSAT history</p>
          <h2 className="t-h2 mt-1">{user.name}</h2>
          <p className="text-fg-muted mt-1 text-sm">Prepared {shortDate(today)}</p>
          <p className="mt-3 text-sm">
            Every score below was entered by the student. This is not an LSAC score report.
            Official, practice, diagnostic and simulated attempts are listed and summarized
            separately.
          </p>
        </header>

        {attempts.length === 0 ? (
          <p className="text-fg-muted">No attempts have been recorded yet.</p>
        ) : (
          <>
            <section aria-labelledby="rep-sum-h">
              <h3 id="rep-sum-h" className="t-h3 mb-2">
                Summary by kind
              </h3>
              <DataTable caption="Scored, completed attempts of each kind" captionHidden>
                <thead>
                  <tr>
                    <Th>Kind</Th>
                    <Th className="text-right">Scored attempts</Th>
                    <Th className="text-right">Highest</Th>
                    <Th className="text-right">Latest</Th>
                    <Th className="text-right">Mean</Th>
                    <Th className="text-right">Median</Th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((s) => (
                    <tr key={s.kind}>
                      <Td>{ATTEMPT_KIND_LABELS[s.kind]}</Td>
                      <TdNum>{s.count}</TdNum>
                      <TdNum>{s.highest ?? "—"}</TdNum>
                      <TdNum>
                        {s.latest ? `${s.latest.score} (${shortDate(s.latest.date)})` : "—"}
                      </TdNum>
                      <TdNum>{fmt(s.mean)}</TdNum>
                      <TdNum>{fmt(s.median)}</TdNum>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </section>

            <section aria-labelledby="rep-off-h">
              <h3 id="rep-off-h" className="t-h3 mb-2">
                Official attempts
              </h3>
              {official.length ? (
                <AttemptTable rows={official} caption="Official LSAT attempts, oldest first" />
              ) : (
                <p className="text-fg-muted text-sm">No official attempts recorded.</p>
              )}
            </section>

            <section aria-labelledby="rep-other-h">
              <h3 id="rep-other-h" className="t-h3 mb-2">
                Practice, diagnostic and simulated attempts
              </h3>
              {other.length ? (
                <AttemptTable rows={other} caption="Other attempts, oldest first" />
              ) : (
                <p className="text-fg-muted text-sm">None recorded.</p>
              )}
            </section>

            <section aria-labelledby="rep-sec-h">
              <h3 id="rep-sec-h" className="t-h3 mb-2">
                Section results
              </h3>
              {orderedSections.length ? (
                <DataTable caption="Section results as entered">
                  <thead>
                    <tr>
                      <Th>Attempt</Th>
                      <Th>#</Th>
                      <Th>Section</Th>
                      <Th className="text-right">Questions</Th>
                      <Th className="text-right">Correct</Th>
                      <Th className="text-right">Unanswered</Th>
                      <Th className="text-right">Time</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedSections.map((s) => {
                      const a = attemptById.get(s.testScoreId)!;
                      return (
                        <tr key={s.id}>
                          <Td className="whitespace-nowrap">
                            {shortDate(a.testDate)} · {ATTEMPT_KIND_LABELS[a.attemptKind]}
                          </Td>
                          <Td>{s.position}</Td>
                          <Td>{SECTION_LABELS[s.sectionType]}</Td>
                          <TdNum>{s.questionCount ?? "—"}</TdNum>
                          <TdNum>{s.correctCount ?? "—"}</TdNum>
                          <TdNum>{s.unansweredCount ?? "—"}</TdNum>
                          <TdNum>{clock(s.timeSpentSeconds)}</TdNum>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataTable>
              ) : (
                <p className="text-fg-muted text-sm">No section results recorded.</p>
              )}
            </section>
          </>
        )}

        {target ? (
          <section aria-labelledby="rep-target-h">
            <h3 id="rep-target-h" className="t-h3 mb-2">
              Target
            </h3>
            <p className="text-sm">
              Target score {target.targetScore ?? "not set"}
              {target.targetTestDate ? ` for ${shortDate(target.targetTestDate)}` : ""}
              {target.weeklyHours !== null
                ? ` · ${target.weeklyHours} study hours a week planned`
                : ""}
              .
            </p>
          </section>
        ) : null}

        <footer className="border-border text-fg-muted border-t pt-3 text-xs">
          Self-reported by the student in PreLaw Advisor. Confirm official scores in your LSAC
          account.
        </footer>
      </article>
    </div>
  );
}
