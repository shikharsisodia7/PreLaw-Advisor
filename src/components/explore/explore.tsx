import Link from "next/link";
import type { ReactNode } from "react";
import { List, Search, Table2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { LiveForm } from "@/components/schools/live-form";
import { Select } from "@/components/ui/form";

/*
 * Explore-page primitives shared by the career, experience, bar admission, areas-of-law and
 * world directories: the search box that sits on the red band, the filter column beside the
 * results, the results header (count, order, view), applied-filter chips, pagination, and the
 * key-facts panel and "on this page" list used on detail pages.
 */

/** The prominent search on the red band (pass as `PageMasthead` `aside`). Works without JS. */
export function MastheadSearch({
  action,
  id,
  label,
  name = "q",
  defaultValue,
  placeholder,
  hidden,
  button = "Search",
  maxLength = 80,
  srOnlyLabel = false,
}: Readonly<{
  action: string;
  id: string;
  label: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  /** Values to carry over (filters already applied). Empty values are skipped. */
  hidden?: Record<string, string | undefined>;
  button?: string;
  maxLength?: number;
  srOnlyLabel?: boolean;
}>) {
  return (
    <form method="get" action={action} role="search">
      <label htmlFor={id} className={cn("t-eyebrow text-fg-muted block", srOnlyLabel && "sr-only")}>
        {label}
      </label>
      <div className="mt-2 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="text-fg pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 opacity-60"
            aria-hidden
          />
          <input
            id={id}
            name={name}
            type="search"
            maxLength={maxLength}
            defaultValue={defaultValue}
            placeholder={placeholder}
            className="border-fg bg-bg text-fg placeholder:text-fg-muted/80 h-11 w-full rounded-md border pr-3 pl-9 text-[0.9375rem]"
          />
        </div>
        {Object.entries(hidden ?? {}).map(([k, v]) =>
          v ? <input key={k} type="hidden" name={k} value={v} /> : null,
        )}
        <button
          type="submit"
          className="pill-dark h-11 shrink-0 rounded-full px-5 text-[0.9375rem] font-bold"
        >
          {button}
        </button>
      </div>
    </form>
  );
}

/** Filter column beside the results. The column is sticky on wide screens. */
export function ExploreLayout({
  filters,
  children,
  filtersLabel = "Filters",
  sticky = true,
}: Readonly<{
  filters: ReactNode;
  children: ReactNode;
  filtersLabel?: string;
  /** Keep the column in view while scrolling. Turn off for long filter lists. */
  sticky?: boolean;
}>) {
  return (
    <div className="page-x mt-8 grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <aside
        aria-label={filtersLabel}
        className={cn(
          sticky &&
            "lg:sticky lg:top-[calc(var(--header-h,5.5rem)+1rem)] lg:max-h-[calc(100dvh-var(--header-h,5.5rem)-2rem)] lg:self-start lg:overflow-y-auto lg:pr-1",
        )}
      >
        {filters}
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Results header: the count as a heading, a supporting line, and order/view controls. */
export function ResultsHeader({
  id = "results-h",
  title,
  meta,
  controls,
  className,
}: Readonly<{
  id?: string;
  title: ReactNode;
  meta?: ReactNode;
  controls?: ReactNode;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "border-rule flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b pb-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 id={id} className="t-h3" aria-live="polite">
          {title}
        </h2>
        {meta ? <p className="t-meta mt-1">{meta}</p> : null}
      </div>
      {controls ? <div className="flex flex-wrap items-end gap-3">{controls}</div> : null}
    </div>
  );
}

/** "Order by" select that applies on change; a button appears only without JavaScript. */
export function SortControl({
  action,
  value,
  options,
  hidden,
  id = "sort",
  name = "sort",
  label = "Order by",
}: Readonly<{
  action: string;
  value: string;
  options: { value: string; label: string }[];
  hidden?: Record<string, string | undefined>;
  id?: string;
  name?: string;
  label?: string;
}>) {
  return (
    <LiveForm method="get" action={action} className="flex items-end gap-2">
      {Object.entries(hidden ?? {}).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <div>
        <label htmlFor={id} className="text-fg-muted mb-1 block text-xs">
          {label}
        </label>
        <Select id={id} name={name} defaultValue={value} className="h-9 w-auto">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>
      <noscript>
        <button
          type="submit"
          className="border-fg h-9 rounded-full border px-4 text-sm font-semibold"
        >
          Apply
        </button>
      </noscript>
    </LiveForm>
  );
}

/** List / table view switch. Links, so the view is in the address and works without JS. */
export function ViewToggle({
  current,
  listHref,
  tableHref,
}: Readonly<{
  current: "list" | "table";
  listHref: string;
  tableHref: string;
}>) {
  const item = (v: "list" | "table", href: string, label: string, Icon: typeof List) => (
    <Link
      href={href}
      aria-current={current === v ? "true" : undefined}
      className="text-fg-muted hover:text-fg aria-[current=true]:bg-fg aria-[current=true]:text-bg inline-flex h-9 items-center gap-1.5 px-3 text-[0.8125rem] font-semibold"
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </Link>
  );
  return (
    <div>
      <span className="text-fg-muted mb-1 block text-xs" id="view-label">
        View
      </span>
      <div
        role="group"
        aria-labelledby="view-label"
        className="border-border-strong flex overflow-hidden rounded-md border"
      >
        {item("list", listHref, "List", List)}
        {item("table", tableHref, "Table", Table2)}
      </div>
    </div>
  );
}

/** Applied filters as removable chips, with "Clear all". */
export function AppliedFilters({
  chips,
  clearHref,
  className,
}: Readonly<{
  chips: { label: string; href: string }[];
  clearHref: string;
  className?: string;
}>) {
  if (!chips.length) return null;
  return (
    <div
      className={cn("mt-3 flex flex-wrap items-center gap-2", className)}
      aria-label="Applied filters"
      role="group"
    >
      {chips.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          className="border-border-strong bg-surface hover:border-fg inline-flex items-center gap-1.5 rounded-md border py-1 pr-2 pl-2.5 text-[0.8125rem] font-medium"
        >
          {c.label}
          <X className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">Remove filter</span>
        </Link>
      ))}
      <Link href={clearHref} className="link text-[0.8125rem] font-semibold">
        Clear all
      </Link>
    </div>
  );
}

/** Previous / page n of m / next. */
export function Pager({
  page,
  pages,
  href,
}: Readonly<{
  page: number;
  pages: number;
  href: (page: number) => string;
}>) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="border-border mt-8 flex items-center justify-between gap-3 border-t pt-5 text-[0.9375rem]"
    >
      {page > 1 ? (
        <Link className="link font-semibold" href={href(page - 1)} rel="prev">
          ← Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="text-fg-muted num">
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <Link className="link font-semibold" href={href(page + 1)} rel="next">
          Next →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/**
 * Key facts for a detail page header, on a white panel (place in the masthead `aside`). Values
 * that are unknown must say so in words; this component never fills them in.
 */
export function KeyFacts({
  title = "Key facts",
  items,
  footer,
}: Readonly<{
  title?: string;
  items: { label: string; value: ReactNode; note?: ReactNode }[];
  footer?: ReactNode;
}>) {
  return (
    <section aria-label={title} className="bg-surface border-border rounded-lg border">
      <h2 className="t-eyebrow text-fg-muted border-border border-b px-5 py-3">{title}</h2>
      <dl className="divide-border divide-y px-5 text-[0.9375rem]">
        {items.map((it) => (
          <div
            key={it.label}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5"
          >
            <dt className="text-fg-muted">{it.label}</dt>
            <dd className="text-right font-bold">
              {it.value}
              {it.note ? <span className="t-meta block font-normal">{it.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      {footer ? <div className="border-border border-t px-5 py-3 text-sm">{footer}</div> : null}
    </section>
  );
}

/** Sticky "On this page" list for long detail pages (wide screens only). */
export function OnThisPage({
  sections,
  className,
}: Readonly<{
  sections: { id: string; label: string }[];
  className?: string;
}>) {
  return (
    <nav
      aria-label="On this page"
      className={cn(
        "hidden lg:sticky lg:top-[calc(var(--header-h,5.5rem)+1rem)] lg:block lg:self-start",
        className,
      )}
    >
      <p className="t-eyebrow text-fg border-rule border-b pb-2">On this page</p>
      <ul className="mt-3 space-y-1.5 text-[0.9375rem]">
        {sections.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className="text-fg-muted hover:text-primary">
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Build a query string from a record, dropping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
