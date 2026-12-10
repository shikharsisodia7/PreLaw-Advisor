import { dayNumber, shortDate } from "@/lib/lsat/dates";
import { dateTicks, dayDomain, scoreDomain } from "@/lib/lsat/chart";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_KINDS,
  KIND_STYLE,
  TEST_FORMAT_SHORT,
} from "@/lib/lsat/taxonomy";
import { scoreSeries, type DateRange, type StatAttempt } from "@/lib/lsat/stats";
import { LineChart, niceTicks } from "@/components/data/line-chart";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";

/**
 * Scaled scores over time, one series per attempt kind (official, practice, diagnostic,
 * simulated), each with its own color, marker and dash so kinds are never read as one line. The
 * target score, when set, is a dotted reference line. Returns null when nothing is plottable.
 */
export function ScoreTrendChart({
  attempts,
  range,
  target,
  title = "Scaled scores over time, one series per kind",
  height,
}: Readonly<{
  attempts: readonly StatAttempt[];
  range?: DateRange;
  target?: number | null;
  title?: string;
  height?: number;
}>) {
  const series = scoreSeries(attempts, range);
  const allPoints = ATTEMPT_KINDS.flatMap((k) => series[k].map((p) => ({ ...p, kind: k })));
  if (!allPoints.length) return null;
  const yValues = [...allPoints.map((p) => p.score), ...(target ? [target] : [])];
  const xDomain = dayDomain(allPoints.map((p) => p.date));
  const yDomain = scoreDomain(yValues);
  return (
    <LineChart
      title={title}
      height={height}
      summary={`Scores over time. ${ATTEMPT_KINDS.filter((k) => series[k].length)
        .map(
          (k) =>
            `${ATTEMPT_KIND_LABELS[k]}: ${series[k].map((p) => `${p.score} on ${shortDate(p.date)}`).join(", ")}.`,
        )
        .join(" ")}${target ? ` Target score ${target}.` : ""}`}
      series={ATTEMPT_KINDS.map((k) => ({
        id: k,
        name: ATTEMPT_KIND_LABELS[k],
        ...KIND_STYLE[k],
        points: series[k].map((p) => ({
          x: dayNumber(p.date),
          y: p.score,
          label: `${ATTEMPT_KIND_LABELS[k]}, ${shortDate(p.date)}: ${p.score}${p.testName ? ` (${p.testName})` : ""}`,
        })),
      }))}
      xDomain={xDomain}
      yDomain={yDomain}
      xTicks={dateTicks(xDomain)}
      yTicks={niceTicks(...yDomain, 5)}
      references={target ? [{ y: target, label: `Target ${target}` }] : []}
      table={
        <DataTable caption="Scored attempts, oldest first">
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Kind</Th>
              <Th>Test</Th>
              <Th>Format</Th>
              <Th className="text-right">Score</Th>
            </tr>
          </thead>
          <tbody>
            {[...allPoints]
              .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
              .map((p) => (
                <tr key={p.id}>
                  <Td>{shortDate(p.date)}</Td>
                  <Td>{ATTEMPT_KIND_LABELS[p.kind]}</Td>
                  <Td>{p.testName ?? "—"}</Td>
                  <Td>{TEST_FORMAT_SHORT[p.format]}</Td>
                  <TdNum>{p.score}</TdNum>
                </tr>
              ))}
          </tbody>
        </DataTable>
      }
    />
  );
}
