import { dayNumber, shortDate } from "@/lib/lsat/dates";
import { dateTicks, dayDomain, scoreDomain } from "@/lib/lsat/chart";
import { type GreScore } from "@/lib/lsat/gre";
import { LineChart, niceTicks } from "@/components/data/line-chart";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";

const writingText = (v: number | null) => (v === null ? "—" : v.toFixed(1));

/**
 * Official GRE Verbal and Quantitative scores over time (both 130–170), each with its own color,
 * marker and dash. Analytical Writing uses a 0–6 scale, so it is listed in the table rather than
 * drawn against the same axis. Only dated attempts can be plotted; returns null when none can.
 */
export function GreTrendChart({ scores }: Readonly<{ scores: readonly GreScore[] }>) {
  const dated = scores.filter((s): s is GreScore & { testDate: string } => !!s.testDate);
  const verbal = dated.filter((s) => s.verbal !== null);
  const quant = dated.filter((s) => s.quant !== null);
  if (!verbal.length && !quant.length) return null;
  const yValues = [...verbal.map((s) => s.verbal!), ...quant.map((s) => s.quant!)];
  const xDomain = dayDomain(dated.map((s) => s.testDate));
  const yDomain = scoreDomain(yValues, 130, 170, 2);
  const list = (rows: typeof dated, pick: (s: GreScore) => number | null) =>
    rows.map((s) => `${pick(s)} on ${shortDate(s.testDate)}`).join(", ");
  const summary = [
    verbal.length ? `Verbal Reasoning: ${list(verbal, (s) => s.verbal)}.` : "",
    quant.length ? `Quantitative Reasoning: ${list(quant, (s) => s.quant)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <LineChart
      title="Official GRE Verbal and Quantitative scores over time"
      summary={`GRE scores over time, each on the 130 to 170 scale. ${summary}`}
      yLabel="Scaled score (130–170)"
      series={[
        {
          id: "verbal",
          name: "Verbal Reasoning",
          color: "var(--primary)",
          marker: "circle",
          points: verbal.map((s) => ({
            x: dayNumber(s.testDate),
            y: s.verbal!,
            label: `Verbal Reasoning, ${shortDate(s.testDate)}: ${s.verbal}`,
          })),
        },
        {
          id: "quant",
          name: "Quantitative Reasoning",
          color: "var(--slate)",
          marker: "square",
          dashed: true,
          points: quant.map((s) => ({
            x: dayNumber(s.testDate),
            y: s.quant!,
            label: `Quantitative Reasoning, ${shortDate(s.testDate)}: ${s.quant}`,
          })),
        },
      ]}
      xDomain={xDomain}
      yDomain={yDomain}
      xTicks={dateTicks(xDomain)}
      yTicks={niceTicks(...yDomain, 5)}
      table={
        <DataTable caption="Official GRE scores, oldest first">
          <thead>
            <tr>
              <Th>Date</Th>
              <Th className="text-right">Verbal</Th>
              <Th className="text-right">Quant</Th>
              <Th className="text-right">Analytical Writing</Th>
            </tr>
          </thead>
          <tbody>
            {dated.map((s) => (
              <tr key={s.id}>
                <Td>{shortDate(s.testDate)}</Td>
                <TdNum>{s.verbal ?? "—"}</TdNum>
                <TdNum>{s.quant ?? "—"}</TdNum>
                <TdNum>{writingText(s.writing)}</TdNum>
              </tr>
            ))}
          </tbody>
        </DataTable>
      }
    />
  );
}
