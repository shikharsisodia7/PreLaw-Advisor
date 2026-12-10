import { useId } from "react";
import type { ReactNode } from "react";
import { niceTicks } from "@/components/data/line-chart";
import { monthDay } from "@/lib/lsat/dates";

/*
 * Two small SVG bar charts used by LSAT analytics. Server components; each has role="img" with
 * a text summary, and the caller passes an equivalent table.
 */

function TableDisclosure({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <details className="mt-3 text-sm">
      <summary className="text-primary cursor-pointer font-semibold underline-offset-4 hover:underline">
        Show the numbers as a table
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** Weekly study minutes (recorded on completed sessions), with an optional goal line. */
export function WeeklyMinutesChart({
  weeks,
  goal,
  summary,
  table,
}: Readonly<{
  weeks: { week: string; actual: number }[];
  goal: number | null;
  summary: string;
  table: ReactNode;
}>) {
  const uid = useId();
  const W = 640;
  const H = 220;
  const pad = { l: 44, r: 12, t: 14, b: 30 };
  const max = Math.max(goal ?? 0, ...weeks.map((w) => w.actual), 60);
  const ticks = niceTicks(0, max, 4);
  const top = Math.max(max, ticks[ticks.length - 1] ?? max);
  const y = (v: number) => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const band = (W - pad.l - pad.r) / Math.max(weeks.length, 1);
  const bw = Math.max(2, Math.min(36, band * 0.7));
  const every = Math.ceil(weeks.length / 8);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6">
        <span className="font-semibold">Weekly study minutes</span>
        {goal ? (
          <span className="text-fg-muted text-xs">Dotted line: weekly goal of {goal} minutes</span>
        ) : null}
      </figcaption>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${uid}-t ${uid}-d`}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[30rem]"
        >
          <title id={`${uid}-t`}>Weekly study minutes</title>
          <desc id={`${uid}-d`}>{summary}</desc>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" />
              <text
                x={pad.l - 8}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="var(--fg-muted)"
              >
                {t}
              </text>
            </g>
          ))}
          {weeks.map((w, i) => {
            const cx = pad.l + band * i + band / 2;
            return (
              <g key={w.week}>
                <rect
                  x={cx - bw / 2}
                  y={y(w.actual)}
                  width={bw}
                  height={Math.max(0, H - pad.b - y(w.actual))}
                  fill="var(--slate)"
                  rx="1"
                >
                  <title>{`Week of ${monthDay(w.week)}: ${w.actual} minutes`}</title>
                </rect>
                {i % every === 0 ? (
                  <text
                    x={cx}
                    y={H - pad.b + 18}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--fg-muted)"
                  >
                    {monthDay(w.week)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={H - pad.b}
            y2={H - pad.b}
            stroke="var(--border-strong)"
          />
          {goal ? (
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(goal)}
              y2={y(goal)}
              stroke="var(--fg)"
              strokeWidth="1.25"
              strokeDasharray="2 4"
            />
          ) : null}
        </svg>
      </div>
      <TableDisclosure>{table}</TableDisclosure>
    </figure>
  );
}

/** Horizontal bars on a fixed 120–180 scale (one bar per group, value printed beside it). */
export function ScoreBars({
  title,
  rows,
  summary,
  table,
}: Readonly<{
  title: string;
  rows: { label: string; value: number | null; note: string }[];
  summary: string;
  table: ReactNode;
}>) {
  const uid = useId();
  const W = 640;
  const rowH = 34;
  const pad = { l: 150, r: 70, t: 8, b: 26 };
  const H = pad.t + rows.length * rowH + pad.b;
  const lo = 120;
  const hi = 180;
  const x = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (W - pad.l - pad.r);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 font-semibold">{title}</figcaption>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${uid}-t ${uid}-d`}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[30rem]"
        >
          <title id={`${uid}-t`}>{title}</title>
          <desc id={`${uid}-d`}>{summary}</desc>
          {[120, 135, 150, 165, 180].map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={pad.t} y2={H - pad.b} stroke="var(--border)" />
              <text x={x(t)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--fg-muted)">
                {t}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const cy = pad.t + i * rowH + rowH / 2;
            return (
              <g key={r.label}>
                <text
                  x={pad.l - 10}
                  y={cy}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize="12"
                  fill="var(--fg)"
                >
                  {r.label}
                </text>
                {r.value === null ? (
                  <text
                    x={pad.l + 4}
                    y={cy}
                    dominantBaseline="middle"
                    fontSize="11"
                    fill="var(--fg-muted)"
                  >
                    {r.note}
                  </text>
                ) : (
                  <>
                    <rect
                      x={pad.l}
                      y={cy - 9}
                      width={Math.max(2, x(r.value) - pad.l)}
                      height={18}
                      fill="var(--slate)"
                      rx="1"
                    >
                      <title>{`${r.label}: ${r.note}`}</title>
                    </rect>
                    <text
                      x={x(r.value) + 6}
                      y={cy}
                      dominantBaseline="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill="var(--fg)"
                    >
                      {r.value.toFixed(1)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <TableDisclosure>{table}</TableDisclosure>
    </figure>
  );
}
