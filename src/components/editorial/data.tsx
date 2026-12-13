import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { safeExternalUrl } from "@/components/data/source";

/*
 * Editorial data primitives: figures, metadata, tags, sources and freshness notes.
 */

export type Stat = {
  label: string;
  value: ReactNode;
  /** What the figure describes: the class, year or cycle it belongs to. */
  note?: ReactNode;
};

const STAT_COLUMNS: Record<3 | 4 | 6, string> = {
  6: "sm:grid-cols-3 lg:grid-cols-6",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  3: "sm:grid-cols-3",
};

/** A row of figures in one bordered strip, divided by hairlines (no card per figure). */
export function StatStrip({
  stats,
  className,
  columns = 6,
}: Readonly<{
  stats: Stat[];
  className?: string;
  columns?: 3 | 4 | 6;
}>) {
  const cols = STAT_COLUMNS[columns];
  return (
    <dl
      className={cn(
        "border-border bg-border grid grid-cols-2 gap-px overflow-hidden rounded-lg border",
        cols,
        className,
      )}
    >
      {stats.map((s) => (
        <div key={s.label} className="bg-surface px-5 py-5">
          <dt className="t-eyebrow text-fg-muted">{s.label}</dt>
          <dd className="t-data mt-1.5">{s.value}</dd>
          {s.note ? <dd className="t-meta mt-1.5">{s.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** Label and value pairs set as a definition list with hairline rules. */
export function MetadataRow({
  items,
  className,
}: Readonly<{
  items: { label: string; value: ReactNode }[];
  className?: string;
}>) {
  return (
    <dl className={cn("divide-border border-border divide-y border-y", className)}>
      {items.map((it) => (
        <div key={it.label} className="grid gap-1 py-3 sm:grid-cols-[13rem_1fr] sm:gap-6">
          <dt className="text-fg-muted text-sm">{it.label}</dt>
          <dd className="text-fg text-[0.9375rem]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Plain text tags separated by middots. Links when an href is given. */
export function TagList({
  tags,
  className,
  label,
}: Readonly<{
  tags: { label: string; href?: string }[];
  className?: string;
  label?: string;
}>) {
  if (!tags.length) return null;
  return (
    <ul aria-label={label} className={cn("flex flex-wrap gap-x-1 gap-y-1 text-sm", className)}>
      {tags.map((t, i) => (
        <li key={t.label} className="flex items-center gap-1">
          {i > 0 ? (
            <span aria-hidden className="text-border-strong">
              ·
            </span>
          ) : null}
          {t.href ? (
            <Link href={t.href} className="link">
              {t.label}
            </Link>
          ) : (
            <span className="text-fg-muted">{t.label}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Link to an area of law, with its one-line description when there is room for it. */
export function PracticeAreaLink({
  slug,
  name,
  description,
  count,
  className,
}: Readonly<{
  slug: string;
  name: string;
  description?: string | null;
  /** Number of schools with verified evidence, when known. */
  count?: number | null;
  className?: string;
}>) {
  return (
    <Link
      href={`/areas-of-law/${slug}`}
      className={cn(
        "group border-border hover:border-rule block border-t py-4 transition-colors",
        className,
      )}
    >
      <span className="flex items-baseline justify-between gap-4">
        <span className="group-hover:text-primary text-[1.0625rem] leading-snug font-bold">
          {name}
        </span>
        {count ? (
          <span className="t-meta num shrink-0">
            {count} {count === 1 ? "school" : "schools"}
          </span>
        ) : null}
      </span>
      {description ? <span className="text-fg-muted mt-1 block text-sm">{description}</span> : null}
    </Link>
  );
}

export type SourceItem = {
  organization: string;
  title: string;
  url?: string | null;
  /** ISO date or Date the source was retrieved. */
  retrieved?: string | Date | null;
  note?: string | null;
};

/** A date-only string is read at noon UTC so it never shifts to the previous day. */
function parseDateText(d: string): Date {
  return new Date(d.length === 10 ? `${d}T12:00:00Z` : d);
}

export function formatMonthYear(d: string | Date | null | undefined): string | null {
  if (!d) return null;
  const date = typeof d === "string" ? parseDateText(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** A numbered list of the sources a page was written from. */
export function SourceBlock({
  sources,
  title = "Sources",
  id = "sources",
  children,
}: Readonly<{
  sources: SourceItem[];
  title?: string;
  id?: string;
  children?: ReactNode;
}>) {
  if (!sources.length) return null;
  return (
    <section aria-labelledby={`${id}-h`} className="rule-top pt-6">
      <h2 id={`${id}-h`} className="t-eyebrow text-fg">
        {title}
      </h2>
      {children ? <p className="t-meta mt-3 max-w-3xl">{children}</p> : null}
      <ol className="mt-4 space-y-3 text-sm">
        {sources.map((s, i) => {
          const href = safeExternalUrl(s.url);
          const when = formatMonthYear(s.retrieved);
          return (
            <li key={`${s.title}-${i}`} className="grid grid-cols-[1.75rem_1fr] gap-1">
              <span className="num text-fg-muted">{i + 1}.</span>
              <span>
                <span className="text-fg">{s.organization}.</span>{" "}
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="link">
                    {s.title}
                    <ExternalLink className="ml-1 inline h-3 w-3 align-baseline" aria-hidden />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span>{s.title}</span>
                )}
                {when ? <span className="text-fg-muted"> Retrieved {when}.</span> : null}
                {s.note ? <span className="text-fg-muted"> {s.note}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * A restrained note saying which year or cycle a block of data describes. Datasets are
 * published on different schedules, so each block states its own.
 */
export function DataFreshness({
  children,
  className,
}: Readonly<{
  children: ReactNode;
  className?: string;
}>) {
  return <p className={cn("t-meta border-border-strong border-l-2 pl-3", className)}>{children}</p>;
}

/** A titled group of filter controls. */
export function FilterGroup({
  legend,
  children,
  className,
}: Readonly<{
  legend: ReactNode;
  children: ReactNode;
  className?: string;
}>) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="t-eyebrow text-fg border-rule mb-3 w-full border-b pb-2">{legend}</legend>
      <div className="space-y-2.5">{children}</div>
    </fieldset>
  );
}
