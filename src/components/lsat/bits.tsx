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

export function KindBadge({ kind }: Readonly<{ kind: AttemptKind }>) {
  const tone: Record<AttemptKind, Tone> = {
    official: "primary",
    practice: "info",
    diagnostic: "warning",
    simulated: "success",
  };
  return <Badge tone={tone[kind]}>{ATTEMPT_KIND_LABELS[kind]}</Badge>;
}

export function StatusBadge({ status }: Readonly<{ status: AttemptStatus }>) {
  const tone: Record<AttemptStatus, Tone> = {
    completed: "neutral",
    incomplete: "warning",
    cancelled: "neutral",
    absent: "neutral",
    scheduled: "info",
  };
  return <Badge tone={tone[status]}>{ATTEMPT_STATUS_LABELS[status]}</Badge>;
}

export function SessionBadge({ status }: Readonly<{ status: StudySessionStatus }>) {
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
}: Readonly<{
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}>) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-fg-muted text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="num mt-0.5 text-2xl leading-tight font-bold">{value}</dd>
      {sub ? <dd className="text-fg-muted text-xs">{sub}</dd> : null}
    </div>
  );
}

/** The extra figures shown on the detailed view of one attempt kind. */
function DetailedStats({ s }: Readonly<{ s: KindSummary }>) {
  return (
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
  );
}

/** Why undated attempts are counted but left off "latest" and the time charts. */
function UndatedNote({ undated }: Readonly<{ undated: number }>) {
  return (
    <p className="text-fg-muted mt-3 text-xs">
      {undated} attempt{undated === 1 ? " has" : "s have"} no test date, so{" "}
      {undated === 1 ? "it is" : "they are"} counted here but not used for &ldquo;latest&rdquo; or
      on time charts.
    </p>
  );
}

/**
 * The statistics for one attempt kind. Each kind has its own block; kinds are never combined.
 */
export function KindSummaryBlock({
  summary,
  detailed = false,
  rangeLabel,
}: Readonly<{
  summary: KindSummary;
  detailed?: boolean;
  rangeLabel?: string;
}>) {
  const s = summary;
  const style = KIND_STYLE[s.kind];
  return (
    <section
      aria-labelledby={`kind-${s.kind}-h`}
      className="border-border bg-surface rounded-lg border border-t-[3px] p-4"
      style={{ borderTopColor: style.color }}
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
            {detailed ? <DetailedStats s={s} /> : <Stat label="Attempts" value={s.count} />}
          </dl>
          {s.undated ? <UndatedNote undated={s.undated} /> : null}
        </>
      )}
    </section>
  );
}

/** Reminder shown wherever students type about a question. */
export function NoQuestionTextNote({ className }: Readonly<{ className?: string }>) {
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

export function DescriptiveNote({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="border-slate bg-slate-soft text-fg rounded-r-md border-l-4 px-4 py-3 text-sm">
      {children}
    </p>
  );
}

/** Where a key figure comes from. Official and practice scores are always labeled apart. */
export type FigureSource = "official" | "practice" | "diagnostic" | "goal" | "plan" | "journal";

const SOURCE_TAG: Record<FigureSource, { label: string; tone: Tone }> = {
  official: { label: "Official", tone: "primary" },
  practice: { label: "Practice", tone: "info" },
  diagnostic: { label: "Diagnostic", tone: "warning" },
  goal: { label: "Your goal", tone: "neutral" },
  plan: { label: "Your plan", tone: "neutral" },
  journal: { label: "Journal", tone: "neutral" },
};

/**
 * One key figure in the portal style: a label, a large tabular value, a line of context and a
 * tag that says where the number comes from (an official score is never shown untagged beside a
 * practice score). Used inside <KeyFigures>.
 */
export function KeyFigure({
  label,
  value,
  sub,
  source,
  className,
}: Readonly<{
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  source?: FigureSource;
  className?: string;
}>) {
  const tag = source ? SOURCE_TAG[source] : null;
  const empty = value === null || value === undefined || value === "";
  return (
    <div
      className={cn(
        "border-border bg-surface flex min-w-0 flex-col rounded-lg border px-4 py-3.5",
        source === "official" && "border-t-primary border-t-[3px]",
        source === "practice" && "border-t-slate border-t-[3px]",
        className,
      )}
    >
      <dt className="text-fg-muted flex min-w-0 flex-wrap-reverse items-start justify-between gap-x-2 gap-y-1 text-[0.8125rem] leading-snug font-semibold">
        <span className="min-w-0">{label}</span>
        {tag ? (
          <span className="shrink-0" aria-hidden>
            <Badge tone={tag.tone} className="px-2 py-0 text-[0.6875rem]">
              {tag.label}
            </Badge>
          </span>
        ) : null}
      </dt>
      <dd className="num text-fg mt-1.5 text-[1.875rem] leading-none font-bold tracking-tight">
        {empty ? (
          <span className="text-fg-muted text-base font-semibold">Not recorded</span>
        ) : (
          value
        )}
        {tag ? <span className="sr-only"> ({tag.label.toLowerCase()})</span> : null}
      </dd>
      {sub ? <dd className="t-meta mt-1.5">{sub}</dd> : null}
    </div>
  );
}

/** A row of key figures (a definition list), two across on phones and up to four on desktop. */
export function KeyFigures({
  label,
  children,
  className,
}: Readonly<{
  label: string;
  children: ReactNode;
  className?: string;
}>) {
  return (
    <dl aria-label={label} className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {children}
    </dl>
  );
}

/** The shaded box that holds a filter form above a table or list. */
export function FilterBox({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div className={cn("bg-surface-muted border-border mb-5 rounded-lg border p-4", className)}>
      {children}
    </div>
  );
}
