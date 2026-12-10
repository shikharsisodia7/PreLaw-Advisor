/**
 * How the published median LSATs are spread across schools: one column per two-point step. It
 * describes the schools' past classes and says nothing about any applicant's chances.
 */
export function LsatHistogram({
  values,
  year,
}: Readonly<{ values: number[]; year: number | null }>) {
  if (!values.length) return null;
  const lo = 140;
  const hi = 180;
  const step = 2;
  const buckets = Array.from({ length: (hi - lo) / step }, (_, i) => ({
    from: lo + i * step,
    n: values.filter((v) => v >= lo + i * step && v < lo + (i + 1) * step).length,
  }));
  buckets[buckets.length - 1]!.n += values.filter((v) => v >= hi).length;
  const max = Math.max(...buckets.map((b) => b.n));
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const peak = buckets.reduce((a, b) => (b.n > a.n ? b : a), buckets[0]!);
  const summary = `Distribution of the median LSAT across ${values.length} schools. The middle school's median is ${median}. The most common range is ${peak.from} to ${peak.from + step - 1}, with ${peak.n} schools.`;
  return (
    <figure>
      <div role="img" aria-label={summary} className="flex h-40 items-end gap-[3px]">
        {buckets.map((b) => (
          <div key={b.from} className="group relative flex h-full flex-1 items-end">
            <div
              className="bg-primary group-hover:bg-primary-deep w-full rounded-t-[2px]"
              style={{ height: `${Math.max(2, (b.n / max) * 100)}%`, opacity: b.n ? 1 : 0.15 }}
              title={`${b.from}–${b.from + step - 1}: ${b.n} schools`}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="text-fg-muted num mt-1.5 flex justify-between text-xs">
        <span>140</span>
        <span>150</span>
        <span>160</span>
        <span>170</span>
        <span>180</span>
      </div>
      <figcaption className="t-meta mt-3">
        Median LSAT of each of {values.length} schools{year ? `, fall ${year} entering class` : ""}.
        The middle school&rsquo;s median is {median}.
      </figcaption>
    </figure>
  );
}
