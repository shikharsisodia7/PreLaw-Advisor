import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * An accessible SVG line / point chart in the house style. It is a server component with no
 * client JavaScript. Each series has its own color AND marker shape (and an optional dash), so
 * series are told apart without relying on color; a legend names them and every point carries
 * a <title>. The SVG has role="img" with a text summary, and callers pass the same numbers as
 * a table through `table`, shown under a disclosure.
 */

export type ChartMarker = "circle" | "square" | "triangle" | "diamond";

export type ChartPoint = { x: number; y: number; label: string };

export type ChartSeries = {
  id: string;
  name: string;
  /** A CSS color, normally a token such as var(--primary). */
  color: string;
  marker: ChartMarker;
  dashed?: boolean;
  /** Draw a line through the points (default true). */
  connect?: boolean;
  points: ChartPoint[];
};

export type ReferenceLine = { y: number; label: string };

const W = 640;
const PAD = { l: 44, r: 16, t: 14, b: 30 };

export function MarkerShape({
  marker,
  x,
  y,
  size = 4.5,
  color,
  children,
}: Readonly<{
  marker: ChartMarker;
  x: number;
  y: number;
  size?: number;
  color: string;
  children?: ReactNode;
}>) {
  const common = { fill: color, stroke: "var(--surface)", strokeWidth: 1.5 };
  if (marker === "square")
    return (
      <rect x={x - size} y={y - size} width={size * 2} height={size * 2} {...common}>
        {children}
      </rect>
    );
  if (marker === "triangle") {
    const s = size * 1.25;
    return (
      <polygon points={`${x},${y - s} ${x + s},${y + s * 0.8} ${x - s},${y + s * 0.8}`} {...common}>
        {children}
      </polygon>
    );
  }
  if (marker === "diamond") {
    const s = size * 1.3;
    return (
      <polygon points={`${x},${y - s} ${x + s},${y} ${x},${y + s} ${x - s},${y}`} {...common}>
        {children}
      </polygon>
    );
  }
  return (
    <circle cx={x} cy={y} r={size} {...common}>
      {children}
    </circle>
  );
}

/** A small legend swatch: the series' line style and marker. */
export function LegendSwatch({
  color,
  marker,
  dashed,
}: Readonly<{
  color: string;
  marker: ChartMarker;
  dashed?: boolean;
}>) {
  return (
    <svg width="28" height="14" viewBox="0 0 28 14" aria-hidden className="shrink-0">
      <line
        x1="1"
        x2="27"
        y1="7"
        y2="7"
        stroke={color}
        strokeWidth="2"
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      <MarkerShape marker={marker} x={14} y={7} size={3.6} color={color} />
    </svg>
  );
}

export function LineChart({
  title,
  summary,
  series,
  xDomain,
  yDomain,
  xTicks,
  yTicks,
  yFormat = (n) => String(n),
  yLabel,
  references = [],
  height = 260,
  table,
  tableLabel = "Show the numbers as a table",
  className,
}: Readonly<{
  /** Visible heading for the figure. */
  title: string;
  /** Plain-language description of what the chart shows (read by screen readers). */
  summary: string;
  series: ChartSeries[];
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: { value: number; label: string }[];
  yTicks: number[];
  yFormat?: (n: number) => string;
  yLabel?: string;
  references?: ReferenceLine[];
  height?: number;
  table?: ReactNode;
  tableLabel?: string;
  className?: string;
}>) {
  const uid = useId();
  const titleId = `${uid}-t`;
  const descId = `${uid}-d`;
  const H = height;
  const [x0, x1] = xDomain;
  const [y0, y1] = yDomain;
  const xs = (x: number) =>
    x1 === x0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((x - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const ys = (y: number) =>
    y1 === y0 ? (PAD.t + H - PAD.b) / 2 : H - PAD.b - ((y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const visible = series.filter((s) => s.points.length);
  return (
    <figure className={cn("min-w-0", className)}>
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="font-semibold">{title}</span>
        {visible.length > 1 || (visible.length === 1 && series.length > 1) ? (
          <ul className="text-fg-muted flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
            {visible.map((s) => (
              <li key={s.id} className="inline-flex items-center gap-1.5">
                <LegendSwatch color={s.color} marker={s.marker} dashed={s.dashed} />
                {s.name}
              </li>
            ))}
          </ul>
        ) : null}
      </figcaption>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[30rem] overflow-visible"
        >
          <title id={titleId}>{title}</title>
          <desc id={descId}>{summary}</desc>
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={ys(t)}
                y2={ys(t)}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x={PAD.l - 8}
                y={ys(t)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="var(--fg-muted)"
                className="num"
              >
                {yFormat(t)}
              </text>
            </g>
          ))}
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={H - PAD.b}
            y2={H - PAD.b}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
          {xTicks.map((t) => (
            <text
              key={`x${t.value}`}
              x={xs(t.value)}
              y={H - PAD.b + 18}
              textAnchor="middle"
              fontSize="11"
              fill="var(--fg-muted)"
            >
              {t.label}
            </text>
          ))}
          {yLabel ? (
            <text x={4} y={PAD.t - 2} fontSize="11" fill="var(--fg-muted)">
              {yLabel}
            </text>
          ) : null}
          {references.map((r) => (
            <g key={`r${r.y}${r.label}`}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={ys(r.y)}
                y2={ys(r.y)}
                stroke="var(--fg)"
                strokeWidth="1.25"
                strokeDasharray="2 4"
              />
              <text
                x={W - PAD.r}
                y={ys(r.y) - 5}
                textAnchor="end"
                fontSize="11"
                fontWeight="600"
                fill="var(--fg)"
              >
                {r.label}
              </text>
            </g>
          ))}
          {visible.map((s) => {
            const pts = [...s.points].sort((a, b) => a.x - b.x);
            const d = pts
              .map((p, i) => `${i ? "L" : "M"}${xs(p.x).toFixed(1)} ${ys(p.y).toFixed(1)}`)
              .join(" ");
            return (
              <g key={s.id}>
                {s.connect !== false && pts.length > 1 ? (
                  <path
                    d={d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeDasharray={s.dashed ? "6 4" : undefined}
                  />
                ) : null}
                {pts.map((p, i) => (
                  <MarkerShape
                    key={`${s.id}-${i}`}
                    marker={s.marker}
                    x={xs(p.x)}
                    y={ys(p.y)}
                    color={s.color}
                  >
                    <title>{p.label}</title>
                  </MarkerShape>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      {table ? (
        <details className="mt-3 text-sm">
          <summary className="text-primary cursor-pointer font-semibold underline-offset-4 hover:underline">
            {tableLabel}
          </summary>
          <div className="mt-2">{table}</div>
        </details>
      ) : null}
    </figure>
  );
}

/** Evenly spaced integer ticks covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, target = 5): number[] {
  if (hi <= lo) return [lo];
  const raw = (hi - lo) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step)
    out.push(Number(v.toFixed(6)));
  return out;
}
