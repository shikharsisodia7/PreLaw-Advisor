import type { ReactNode } from "react";
import type { AttemptKind, AttemptStatus } from "@/db/schema/workspace";
import type { StudySessionStatus } from "@/db/schema/lsat";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_STATUS_LABELS,
  KIND_STYLE,
  SESSION_STATUS_LABELS,
} from "@/lib/lsat/taxonomy";
import { fmt, type KindSummary, signed } from "@/lib/lsat/stats";
import { shortDate } from "@/lib/lsat/dates";
import { cn } from "@/lib/cn";
import { Badge, type Tone } from "@/components/ui/badge";
import { LegendSwatch } from "@/components/data/line-chart";

export function KindBadge({ kind }: { kind: AttemptKind }) {
  const tone: Record<AttemptKind, Tone> = {
    official: "primary",
    practice: "info",
    diagnostic: "warning",
    simulated: "success",
  };
  return <Badge tone={tone[kind]}>{ATTEMPT_KIND_LABELS[kind]}</Badge>;
}

export function StatusBadge({ status }: { status: AttemptStatus }) {
  const tone: Record<AttemptStatus, Tone> = {
    completed: "neutral",
    incomplete: "warning",
    cancelled: "neutral",
    absent: "neutral",
    scheduled: "info",
  };
  return <Badge tone={tone[status]}>{ATTEMPT_STATUS_LABELS[status]}</Badge>;
}

export function SessionBadge({ status }: { status: StudySessionStatus }) {
  const tone: Record<StudySessionStatus, Tone> = {
    planned: "info",
    completed: "success",
    missed: "danger",
    rescheduled: "neutral",
    skipped: "neutral",
  };
  return <Badge tone={tone[status]}>{SESSION_STATUS_LABELS[status]}</Badge>;
}

/** A labelled value pair inside a definition list. */
export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-fg-muted text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="num mt-0.5 text-2xl leading-tight font-bold">{value}</dd>
      {sub ? <dd className="text-fg-muted text-xs">{sub}</dd> : null}
    </div>
  );
}

/**
 * The statistics for one attempt kind. Each kind has its own block; kinds are never combined.
 */
export function KindSummaryBlock({
  summary,
  detailed = false,
  rangeLabel,
}: {
  summary: KindSummary;
  detailed?: boolean;
  rangeLabel?: string;
}) {
  const s = summary;
  const style = KIND_STYLE[s.kind];
  return (
    <section
      aria-labelledby={`kind-${s.kind}-h`}
      className="border-border bg-surface rounded-lg border p-4"
    >
      <h3 id={`kind-${s.kind}-h`} className="flex items-center gap-2 font-sans text-base font-bold">
        <LegendSwatch color={style.color} marker={style.marker} dashed={style.dashed} />
        {ATTEMPT_KIND_LABELS[s.kind]} attempts
        <span className="text-fg-muted text-sm font-normal">({s.count})</span>
      </h3>
      {s.count === 0 ? (
        <p className="text-fg-muted mt-3 text-sm">
          No scored {ATTEMPT_KIND_LABELS[s.kind].toLowerCase()} attempts
          {rangeLabel ? ` ${rangeLabel}` : ""}.
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Stat
              label="Latest"
              value={s.latest?.score ?? "—"}
              sub={s.latest ? shortDate(s.latest.date) : "Add a test date"}
            />
            <Stat label="Highest" value={s.highest ?? "—"} />
            {detailed ? (
              <>
                <Stat label="Lowest" value={s.lowest ?? "—"} />
                <Stat label="Mean" value={fmt(s.mean)} />
                <Stat label="Median" value={fmt(s.median)} />
                <Stat
                  label="First → latest"
                  value={signed(s.improvement)}
                  sub={
                    s.improvement === null
                      ? "Needs two dated attempts"
                      : `${s.first!.score} → ${s.latest!.score}`
                  }
                />
                <Stat
                  label="Volatility"
                  value={s.volatility === null ? "—" : fmt(s.volatility, 1)}
                  sub={s.volatility === null ? s.volatilityNote : "Sample standard deviation"}
                  className="col-span-2 sm:col-span-3"
                />
              </>
            ) : (
              <Stat label="Attempts" value={s.count} />
            )}
          </dl>
          {s.undated ? (
            <p className="text-fg-muted mt-3 text-xs">
              {s.undated} attempt{s.undated === 1 ? " has" : "s have"} no test date, so{" "}
              {s.undated === 1 ? "it is" : "they are"} counted here but not used for
              &ldquo;latest&rdquo; or on time charts.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Reminder shown wherever students type about a question. */
export function NoQuestionTextNote({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "border-warning/40 bg-warning-soft text-fg rounded-md border-l-4 px-4 py-3 text-sm",
        className,
      )}
    >
      <strong className="font-semibold">Use your own words.</strong> LSAT questions are copyrighted.
      Do not paste or retype question text, passages or answer choices. Record the test, the
      question number and your own reasoning instead.
    </p>
  );
}

export function DescriptiveNote({ children }: { children: ReactNode }) {
  return (
    <p className="border-slate bg-slate-soft text-fg border-l-4 px-4 py-3 text-sm">{children}</p>
  );
}
