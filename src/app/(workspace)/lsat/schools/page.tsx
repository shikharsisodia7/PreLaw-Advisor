import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { BAND_LABELS } from "@/lib/positioning";
import { shortDate } from "@/lib/lsat/dates";
import { compareScore, type ScoreVsSchool } from "@/lib/lsat/schools";
import { signed, summarizeKind } from "@/lib/lsat/stats";
import { loadAttempts, loadSavedSchoolPercentiles, toStat } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { KeyFigure, KeyFigures } from "@/components/lsat/bits";

export const metadata: Metadata = { title: "LSAT and your saved schools" };
export const dynamic = "force-dynamic";

const NR = <span className="text-fg-muted">Not reported</span>;

function Diffs({ c }: { c: ScoreVsSchool | null }) {
  if (!c) return <span className="text-fg-muted">—</span>;
  if (c.vs25 === null && c.vs50 === null && c.vs75 === null) return NR;
  const one = (label: string, v: number | null) => (
    <span className="whitespace-nowrap">
      <span className="text-fg-muted">{label}</span>{" "}
      <span className="font-semibold">{v === null ? "n/r" : signed(v)}</span>
    </span>
  );
  return (
    <span className="num inline-flex flex-wrap gap-x-3 gap-y-0.5">
      {one("25th", c.vs25)}
      {one("Med", c.vs50)}
      {one("75th", c.vs75)}
    </span>
  );
}

export default async function LsatSchoolsPage() {
  const user = await requireUser("/lsat/schools");
  const [rows, schools] = await Promise.all([
    loadAttempts(user.id),
    loadSavedSchoolPercentiles(user.id),
  ]);
  const official = summarizeKind(rows.map(toStat), "official");
  const highest = official.highest;
  const latest = official.latest?.score ?? null;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="Your LSAT and your saved schools"
        description="Your official LSAT beside each saved school's published 25th percentile, median and 75th percentile LSAT."
      />

      <p className="border-primary bg-primary-soft text-fg rounded-r-md border-l-4 px-5 py-4 text-[0.9375rem]">
        <strong className="font-semibold">Descriptive, not a prediction.</strong> Published
        percentiles describe the LSAT scores of a past entering class. They are not cutoffs, and
        where your score falls says nothing about your chance of admission. Only official, completed
        LSAT scores are used here; practice scores never are.
      </p>

      <KeyFigures label="Official scores used here">
        <KeyFigure
          label="Highest official"
          source="official"
          value={highest}
          sub="Used for “where your highest falls”"
        />
        <KeyFigure
          label="Latest official"
          source="official"
          value={latest}
          sub={official.latest ? shortDate(official.latest.date) : "No dated official score"}
        />
        <KeyFigure
          label="Saved schools"
          value={schools.length}
          sub={`${schools.filter((x) => x.p50 !== null).length} with a published median`}
        />
        <KeyFigure
          label="Practice scores"
          value="Not used"
          className="[&_dd.num]:text-[1.25rem]"
          sub="Only official, completed attempts count"
        />
      </KeyFigures>

      {highest === null ? (
        <EmptyState
          title="No official LSAT score recorded"
          action={<ButtonLink href="/lsat/scores#add">Record an official score</ButtonLink>}
        >
          This comparison uses official, completed LSAT attempts only. Record an official score to
          see it beside your saved schools&rsquo; published figures.
        </EmptyState>
      ) : null}

      {schools.length === 0 ? (
        <EmptyState
          title="No saved schools"
          action={<ButtonLink href="/schools">Browse the directory</ButtonLink>}
        >
          Save schools from the directory or a school&rsquo;s page to compare them here.
        </EmptyState>
      ) : (
        <WorkspaceSection
          id="compare"
          title="Saved schools"
          description="Differences are your score minus each published figure. “n/r” means the school did not report that figure."
        >
          <DataTable caption="Your official LSAT compared with each saved school's published LSAT percentiles">
            <thead>
              <tr>
                <Th>School</Th>
                <Th>Entering class</Th>
                <Th className="text-right">25th</Th>
                <Th className="text-right">Median</Th>
                <Th className="text-right">75th</Th>
                <Th>Highest official{highest !== null ? ` (${highest})` : ""}</Th>
                <Th>Latest official{latest !== null ? ` (${latest})` : ""}</Th>
                <Th>Where your highest falls</Th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s) => {
                const p = { p25: s.p25, p50: s.p50, p75: s.p75 };
                const reported = s.p25 !== null || s.p50 !== null || s.p75 !== null;
                const h = compareScore(highest, p);
                const l = compareScore(latest, p);
                return (
                  <tr key={s.savedId}>
                    <Td className="font-medium">
                      <Link href={`/schools/${s.slug}`} className="link">
                        {s.name}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {reported && s.statsYear ? (
                        <>
                          Fall {s.statsYear}
                          <span className="text-fg-muted block text-xs">
                            ABA report {s.statsYear}
                          </span>
                        </>
                      ) : (
                        NR
                      )}
                    </Td>
                    <TdNum>{s.p25 ?? NR}</TdNum>
                    <TdNum>{s.p50 ?? NR}</TdNum>
                    <TdNum>{s.p75 ?? NR}</TdNum>
                    <Td>{reported ? <Diffs c={h} /> : NR}</Td>
                    <Td>{reported ? <Diffs c={l} /> : NR}</Td>
                    <Td className="text-sm">
                      {h && h.band !== "insufficient_data" ? (
                        <Badge tone="neutral">{BAND_LABELS[h.band]}</Badge>
                      ) : h ? (
                        BAND_LABELS[h.band]
                      ) : (
                        <span className="text-fg-muted">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
          <p className="text-fg-muted mt-3 text-xs">
            Figures are each school&rsquo;s latest verified ABA Standard 509 admissions data for the
            whole entering class. A school page shows the source document.
          </p>
        </WorkspaceSection>
      )}
    </div>
  );
}
