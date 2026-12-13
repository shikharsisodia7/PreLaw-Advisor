import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Circle, CircleCheck, CircleDashed } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * A portal panel: a white surface with a 1px border and an 8px radius, opened by a header row
 * (title, optional one-line description, optional action link). Panels group one subject; use a
 * table or list inside, not more panels.
 */
export function Panel({
  id,
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  flush = false,
}: Readonly<{
  id: string;
  title: ReactNode;
  description?: ReactNode;
  action?: { href: string; label: string } | ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Let tables and lists run to the panel's edges. */
  flush?: boolean;
}>) {
  const act =
    action && typeof action === "object" && "href" in (action as object) ? (
      <Link
        href={(action as { href: string }).href}
        className="text-primary hover:text-primary-strong inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap hover:underline"
      >
        {(action as { label: string }).label}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    ) : (
      (action as ReactNode)
    );
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className={cn("bg-surface border-border scroll-mt-44 rounded-lg border", className)}
    >
      <div className="border-border flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b px-5 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h2 id={`${id}-h`} className="text-[1.0625rem] leading-snug font-bold">
            {title}
          </h2>
          {description ? <p className="t-meta mt-0.5">{description}</p> : null}
        </div>
        {act ? <div className="shrink-0 pt-0.5">{act}</div> : null}
      </div>
      <div className={cn(flush ? "" : "px-5 py-4 sm:px-6", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A horizontal progress bar with an accessible name and value. */
export function ProgressBar({
  value,
  label,
  className,
  tone = "primary",
}: Readonly<{
  /** 0–100 */
  value: number;
  label: string;
  className?: string;
  tone?: "primary" | "success";
}>) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("bg-band h-2 overflow-hidden rounded-full", className)}
    >
      <div
        className={cn("h-full rounded-full", tone === "success" ? "bg-success" : "bg-primary")}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export type Completion = "complete" | "started" | "empty";

/** The completion mark used in section lists and the sidebar. Text, not color, carries it. */
export function CompletionMark({
  state,
  className,
}: Readonly<{ state: Completion; className?: string }>) {
  const cls = cn("h-5 w-5 shrink-0", className);
  if (state === "complete")
    return (
      <>
        <CircleCheck className={cn(cls, "text-success")} aria-hidden />
        <span className="sr-only">Complete: </span>
      </>
    );
  if (state === "started")
    return (
      <>
        <CircleDashed className={cn(cls, "text-warning")} aria-hidden />
        <span className="sr-only">Started: </span>
      </>
    );
  return (
    <>
      <Circle className={cn(cls, "text-border-strong")} aria-hidden />
      <span className="sr-only">Not started: </span>
    </>
  );
}

/** A label/value list in two columns; values that are missing say so in words. */
export function FactList({
  items,
  className,
}: Readonly<{
  items: { label: string; value: ReactNode; note?: ReactNode }[];
  className?: string;
}>) {
  return (
    <dl className={cn("divide-border divide-y text-[0.9375rem]", className)}>
      {items.map((it) => (
        <div key={it.label} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="text-fg-muted">{it.label}</dt>
          <dd className="text-right font-semibold">
            {it.value}
            {it.note ? <span className="t-meta block font-normal">{it.note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
