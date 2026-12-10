import Link from "next/link";
import type { ReactNode } from "react";
import type { School, userContextForSchool } from "@/server/school";

export type TabProps = {
  school: School;
  sp: { year?: string; cycle?: string; empYear?: string; barYear?: string };
  ctx: Awaited<ReturnType<typeof userContextForSchool>> | null;
  signedIn: boolean;
};

/** Year selector rendered as links (works without JavaScript, shareable URLs). */
export function YearPicker({
  school,
  tab,
  param,
  years,
  selected,
  label,
  format = (y) => String(y),
}: Readonly<{
  school: School;
  tab: string;
  param: string;
  years: (number | string)[];
  selected: number | string | null;
  label: string;
  format?: (y: number | string) => string;
}>) {
  if (years.length <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1.5 text-sm">
      <span className="text-fg-muted mr-1">{label}:</span>
      {years.map((y) => (
        <Link
          key={y}
          href={`/schools/${school.slug}?tab=${tab}&${param}=${encodeURIComponent(String(y))}`}
          aria-current={String(y) === String(selected) ? "true" : undefined}
          className="border-border text-fg-muted hover:bg-surface-muted aria-[current=true]:border-primary aria-[current=true]:bg-primary-soft aria-[current=true]:text-primary-strong rounded-md border px-2.5 py-0.5 text-xs font-medium"
        >
          {format(y)}
        </Link>
      ))}
    </nav>
  );
}

export function SectionHeading({
  children,
  id,
  source,
}: Readonly<{
  children: ReactNode;
  id?: string;
  source?: ReactNode;
}>) {
  return (
    <div className="border-rule mb-5 flex flex-wrap items-end justify-between gap-2 border-b pb-2.5">
      <h2 id={id} className="t-h3 text-[1.375rem]">
        {children}
      </h2>
      {source}
    </div>
  );
}

export function KeyValue({ items }: Readonly<{ items: { k: ReactNode; v: ReactNode }[] }>) {
  return (
    <dl className="divide-border border-border divide-y border-y">
      {items.map((it, i) => (
        <div
          key={i}
          className="grid grid-cols-1 gap-1 py-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4"
        >
          <dt className="text-fg-muted">{it.k}</dt>
          <dd className="text-fg">{it.v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Note({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="text-fg-muted mt-3 text-xs leading-relaxed">{children}</p>;
}
