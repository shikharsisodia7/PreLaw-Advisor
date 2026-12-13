import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { BAND_SHORT, type Percentiles } from "@/lib/positioning";
import { shortDate } from "@/lib/lsat/dates";
import {
  compareGre,
  completedGre,
  GRE_MEASURE_LABELS,
  GRE_MEASURE_SHORT,
  GRE_MEASURES,
  hasAnyGrePercentile,
  latestGre,
  plannedGre,
  type GreMeasure,
} from "@/lib/lsat/gre";
import { signed } from "@/lib/lsat/stats";
import { loadOtherAdmissionsTests, loadSavedSchoolGrePercentiles } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { KeyFigure, KeyFigures } from "@/components/lsat/bits";
import { GreTrendChart } from "@/components/lsat/gre-trend";

export const metadata: Metadata = { title: "GRE history" };
export const dynamic = "force-dynamic";

const NR = <span className="text-fg-muted">Not reported</span>;

/** Writing is reported to one decimal place; Verbal and Quant are whole numbers. */
const schoolsWord = (n: number) => (n === 1 ? "school" : "schools");

const show = (m: GreMeasure, v: number | null) => {
  if (v === null) return null;
  return m === "writing" ? v.toFixed(1) : String(v);
};

function PercentileCell({ m, p }: Readonly<{ m: GreMeasure; p: Percentiles }>) {
  if (p.p25 === null && p.p50 === null && p.p75 === null) return NR;
  const one = (v: number | null) => show(m, v) ?? "n/r";
  return (
    <span className="num whitespace-nowrap">
      {one(p.p25)} / {one(p.p50)} / {one(p.p75)}
    </span>
  );
}

export default async function GreHistoryPage() {
  const user = await requireUser("/lsat/gre");
  const today = todayIn();
  const [rows, schools] = await Promise.all([
    loadOtherAdmissionsTests(user.id),
    loadSavedSchoolGrePercentiles(user.id),
  ]);
  const greRows = rows.filter((r) => r.test === "gre");
  const scores = completedGre(greRows);
  const latest = latestGre(scores);
  const planned = plannedGre(greRows, today);
  const newestFirst = [...scores].reverse();
  const withFigures = schools.filter((s) => hasAnyGrePercentile(s));

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="GRE history"
        description="Your official GRE scores as you entered them: Verbal Reasoning, Quantitative Reasoning and Analytical Writing. Nothing is imported from ETS."
        actions={<ButtonLink href="/profile#testing">Add a GRE score</ButtonLink>}
      />

      <p className="border-primary bg-primary-soft text-fg rounded-r-md border-l-4 px-5 py-4 text-[0.9375rem]">
        <strong className="font-semibold">The GRE is its own test.</strong> PreLaw Advisor never
        converts a GRE score to an LSAT score, never mixes the two in a chart, and never estimates a
        chance of admission. Where a school published GRE percentiles, your score is placed among
        them as a description of a past entering class.
      </p>

      <KeyFigures label="Your latest official GRE">
        {GRE_MEASURES.map((m) => (
          <KeyFigure
            key={m}
            label={`Latest ${GRE_MEASURE_LABELS[m]}`}
            source="official"
            value={show(m, latest?.[m] ?? null) ?? "—"}
            sub={latest ? shortDate(latest.testDate) : "No official GRE score"}
          />
        ))}
        <KeyFigure
          label="Official GRE attempts"
          value={scores.length}
          sub={planned.length ? `Next planned ${shortDate(planned[0])}` : "None planned"}
        />
      </KeyFigures>

      <WorkspaceSection
        id="history"
        title="Scores"
        description="Official, completed attempts. Add or remove GRE scores on your applicant profile."
      >
        {scores.length ? (
          <div className="space-y-6">
            <GreTrendChart scores={scores} />
            <DataTable caption="Your official GRE scores, newest first">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th className="text-right">Verbal (130–170)</Th>
                  <Th className="text-right">Quant (130–170)</Th>
                  <Th className="text-right">Analytical Writing (0–6)</Th>
                </tr>
              </thead>
              <tbody>
                {newestFirst.map((s) => (
                  <tr key={s.id}>
                    <Td className="whitespace-nowrap">
                      {s.testDate ? shortDate(s.testDate) : "No date"}
                    </Td>
                    <TdNum>{s.verbal ?? NR}</TdNum>
                    <TdNum>{s.quant ?? NR}</TdNum>
                    <TdNum>{show("writing", s.writing) ?? NR}</TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        ) : (
          <EmptyState
            title="No official GRE score recorded"
            action={<ButtonLink href="/profile#testing">Add a GRE score</ButtonLink>}
          >
            Record a GRE score on your applicant profile to see it here. Planned tests appear once
            they have a score.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="schools"
        title="Your saved schools' published GRE figures"
        description="25th / median / 75th percentile from each school's latest verified ABA Standard 509 report, whole entering class."
      >
        <p className="text-fg-muted mb-4 text-sm">
          ABA Standard 509 reports include GRE percentiles only for the schools that reported them,
          and most schools report none.{" "}
          {schools.length
            ? `${withFigures.length} of your ${schools.length} saved ${schoolsWord(schools.length)} reported GRE figures in its latest report.`
            : ""}{" "}
          A school without figures shows &ldquo;Not reported&rdquo;; that is not a statement about
          whether it accepts the GRE.
        </p>
        {schools.length === 0 ? (
          <EmptyState
            title="No saved schools"
            action={<ButtonLink href="/schools">Browse the directory</ButtonLink>}
          >
            Save schools from the directory to see their published GRE figures here.
          </EmptyState>
        ) : (
          <DataTable caption="Each saved school's published GRE percentiles beside your latest official GRE">
            <thead>
              <tr>
                <Th>School</Th>
                <Th>ABA report</Th>
                <Th className="text-right">GRE enrollees</Th>
                {GRE_MEASURES.map((m) => (
                  <Th key={m}>{GRE_MEASURE_SHORT[m]} 25th / med / 75th</Th>
                ))}
                <Th>Where your latest falls</Th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s) => {
                const reported = hasAnyGrePercentile(s);
                const c = compareGre(latest, s);
                return (
                  <tr key={s.savedId}>
                    <Td className="font-medium">
                      <Link href={`/schools/${s.slug}`} className="link">
                        {s.name}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">{s.reportYear ?? NR}</Td>
                    <TdNum>{s.greEnrollees ?? NR}</TdNum>
                    {GRE_MEASURES.map((m) => (
                      <Td key={m}>
                        <PercentileCell m={m} p={s[m]} />
                      </Td>
                    ))}
                    <Td className="text-sm">
                      {reported && latest ? (
                        <ul className="space-y-0.5">
                          {GRE_MEASURES.map((m) => {
                            const x = c[m];
                            if (!x) return null;
                            return (
                              <li key={m} className="whitespace-nowrap">
                                <span className="text-fg-muted">{GRE_MEASURE_SHORT[m]}:</span>{" "}
                                {BAND_SHORT[x.band]}
                                {x.vs50 === null ? null : (
                                  <span className="text-fg-muted num">
                                    {" "}
                                    ({signed(x.vs50, m === "writing" ? 1 : 0)} vs. median)
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <span className="text-fg-muted">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
        <p className="text-fg-muted mt-3 text-xs">
          Descriptive only. Published percentiles describe a past entering class; they are not
          cutoffs and say nothing about your chance of admission. A school page shows the source
          document.
        </p>
      </WorkspaceSection>
    </div>
  );
}
