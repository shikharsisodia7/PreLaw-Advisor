import { BAND_LABELS, markerPercent, positionAgainst, type Percentiles } from "@/lib/positioning";
import { cn } from "@/lib/cn";

/**
 * Published 25th–75th percentile band with the median, and (optionally) the applicant's own
 * number. Descriptive only — the caption states that it is not an admissions prediction.
 */
export function PercentileBar({
  label,
  p,
  userValue,
  scale,
  format = String,
  userLabel = "You",
}: Readonly<{
  label: string;
  p: Percentiles;
  userValue?: number | null;
  scale: { min: number; max: number };
  format?: (n: number) => string;
  userLabel?: string;
}>) {
  const complete = p.p25 !== null && p.p50 !== null && p.p75 !== null;
  const band = positionAgainst(userValue ?? null, p);
  const lo = complete ? Math.min(scale.min, p.p25!, userValue ?? Infinity) : scale.min;
  const hi = complete ? Math.max(scale.max, p.p75!, userValue ?? -Infinity) : scale.max;
  const pos = (n: number) => markerPercent(n, lo, hi);
  let summary = `${label}: the school did not publish all three percentiles for this class.`;
  if (complete) {
    const userPart =
      userValue !== null && userValue !== undefined
        ? ` Your ${label} ${format(userValue)} — ${BAND_LABELS[band].toLowerCase()}.`
        : "";
    summary = `${label}: published 25th percentile ${format(p.p25!)}, median ${format(p.p50!)}, 75th percentile ${format(p.p75!)}.${userPart}`;
  }

  return (
    <figure className="w-full">
      <figcaption className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        {complete ? (
          <span className="num text-fg-muted text-xs">
            25th <strong className="text-fg">{format(p.p25!)}</strong> · Median{" "}
            <strong className="text-fg">{format(p.p50!)}</strong> · 75th{" "}
            <strong className="text-fg">{format(p.p75!)}</strong>
          </span>
        ) : (
          <span className="text-fg-muted text-xs italic">Not published</span>
        )}
      </figcaption>
      <div className="relative h-9" aria-hidden>
        <div className="bg-surface-muted absolute top-4 right-0 left-0 h-1 rounded-sm" />
        {complete ? (
          <>
            <div
              className="bg-primary-soft ring-primary/30 absolute top-2.5 h-4 rounded-md ring-1"
              style={{
                left: `${pos(p.p25!)}%`,
                width: `${Math.max(1.5, pos(p.p75!) - pos(p.p25!))}%`,
              }}
            />
            <div
              className="bg-primary-strong absolute top-1.5 h-6 w-0.5"
              style={{ left: `calc(${pos(p.p50!)}% - 1px)` }}
            />
          </>
        ) : null}
        {userValue !== null && userValue !== undefined ? (
          <div
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${pos(userValue)}%` }}
          >
            <div className="border-t-fg h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent" />
            <div className="bg-fg h-5 w-0.5" />
          </div>
        ) : null}
      </div>
      <div className="num text-fg-muted flex justify-between text-[11px]" aria-hidden>
        <span>{format(lo)}</span>
        <span>{format(hi)}</span>
      </div>
      {userValue !== null && userValue !== undefined ? (
        <p
          className={cn("mt-1 text-sm", band === "insufficient_data" ? "text-fg-muted" : "text-fg")}
        >
          <span className="font-medium">
            {userLabel}: {format(userValue)}
          </span>{" "}
          — {BAND_LABELS[band]}
        </p>
      ) : null}
      <span className="sr-only">{summary}</span>
    </figure>
  );
}
