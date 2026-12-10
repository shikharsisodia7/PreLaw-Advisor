export type Point = { year: number; value: number };

/**
 * A small multiple: a title, the latest value, and a line through every year on file. The
 * vertical scale fits the school's own range, so it shows direction over time, not how the
 * school compares with others. A text summary carries the same numbers for assistive technology.
 */
export function Sparkline({
  title,
  points,
  format,
  unit,
}: Readonly<{
  title: string;
  points: Point[];
  format: (n: number) => string;
  unit?: string;
}>) {
  const pts = [...points].sort((a, b) => a.year - b.year);
  if (pts.length === 0) return null;
  const last = pts.at(-1)!;
  const first = pts[0]!;
  const w = 220;
  const h = 64;
  const pad = 6;
  const vals = pts.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (i: number) =>
    pad + (pts.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (pts.length - 1));
  const y = (v: number) => h - pad - ((v - lo) / span) * (h - 2 * pad);
  const path = pts
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`)
    .join(" ");
  const readings = pts.map((p) => `${p.year} ${format(p.value)}${unit ?? ""}`).join(", ");
  const summary = `${title}: ${readings}.`;
  return (
    <figure className="border-border bg-surface rounded-lg border p-4">
      <figcaption className="text-fg-muted text-sm font-semibold">{title}</figcaption>
      <p className="num mt-1 font-serif text-[1.75rem] leading-none font-semibold">
        {format(last.value)}
        {unit ? <span className="text-fg-muted text-base font-normal">{unit}</span> : null}
        <span className="text-fg-muted ml-2 font-sans text-sm font-normal">{last.year}</span>
      </p>
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${w} ${h}`}
        className="mt-3 h-auto w-full overflow-visible"
      >
        <path
          d={path}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        {pts.map((p, i) => (
          <circle
            key={p.year}
            cx={x(i)}
            cy={y(p.value)}
            r={i === pts.length - 1 ? 3.5 : 2}
            fill={i === pts.length - 1 ? "var(--primary)" : "var(--surface)"}
            stroke="var(--primary)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          >
            <title>{`${p.year}: ${format(p.value)}${unit ?? ""}`}</title>
          </circle>
        ))}
      </svg>
      <div aria-hidden className="text-fg-muted num mt-1 flex justify-between text-xs">
        <span>{first.year}</span>
        <span>
          {format(lo)}–{format(hi)}
          {unit ?? ""}
        </span>
        <span>{last.year}</span>
      </div>
    </figure>
  );
}
