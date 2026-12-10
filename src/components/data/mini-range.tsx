import { markerPercent } from "@/lib/positioning";

type Num = number | string | null;

/**
 * A compact 25th–75th percentile band with the median tick, drawn on a fixed scale so rows are
 * comparable at a glance. Purely a picture of numbers printed beside it, so it is hidden from
 * assistive technology.
 */
export function MiniRange({
  p25,
  p50,
  p75,
  scale,
}: Readonly<{
  p25: Num;
  p50: Num;
  p75: Num;
  scale: { min: number; max: number };
}>) {
  if (p50 === null) return null;
  const pos = (n: number) => markerPercent(n, scale.min, scale.max);
  const lo = p25 === null ? Number(p50) : Number(p25);
  const hi = p75 === null ? Number(p50) : Number(p75);
  return (
    <span aria-hidden className="relative mt-2 block h-2 w-full min-w-[5.5rem]">
      <span className="bg-border absolute top-1/2 right-0 left-0 h-px" />
      <span
        className="bg-primary/25 border-primary/50 absolute top-0 h-2 rounded-[2px] border"
        style={{ left: `${pos(lo)}%`, width: `${Math.max(2, pos(hi) - pos(lo))}%` }}
      />
      <span
        className="bg-primary absolute top-[-2px] h-3 w-[2px]"
        style={{ left: `calc(${pos(Number(p50))}% - 1px)` }}
      />
    </span>
  );
}

/** A single value drawn as a filled bar from the scale's minimum. */
export function MiniBar({
  value,
  scale,
}: Readonly<{ value: Num; scale: { min: number; max: number } }>) {
  if (value === null) return null;
  const w = markerPercent(Number(value), scale.min, scale.max);
  return (
    <span aria-hidden className="bg-border/60 mt-2 block h-1.5 w-full min-w-[5.5rem] rounded-[1px]">
      <span className="bg-primary block h-full rounded-[1px]" style={{ width: `${w}%` }} />
    </span>
  );
}
