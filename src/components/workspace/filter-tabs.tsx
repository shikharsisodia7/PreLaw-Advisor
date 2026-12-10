import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A row of pill links that filter a list or switch its view (server-rendered, `?param=` links).
 * The current one carries `aria-current` so the state is announced, not only colored.
 */
export function FilterTabs({
  label,
  items,
  className,
}: Readonly<{
  /** Accessible name of the navigation, e.g. "Filter by status". */
  label: string;
  items: { href: string; label: ReactNode; count?: number; current: boolean }[];
  className?: string;
}>) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap gap-2">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              aria-current={it.current ? "true" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-semibold whitespace-nowrap",
                it.current
                  ? "border-fg bg-fg text-bg"
                  : "border-border-strong text-fg hover:border-fg hover:bg-band",
              )}
            >
              {it.label}
              {it.count !== undefined ? (
                <span className={cn("num", it.current ? "opacity-80" : "text-fg-muted")}>
                  {it.count}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A compact row of counts (each counted from what the student entered, never estimated). */
export function StatGrid({
  items,
  className,
}: Readonly<{
  items: { label: string; value: ReactNode; note?: ReactNode }[];
  className?: string;
}>) {
  return (
    <dl
      className={cn(
        "border-border bg-border grid grid-cols-2 gap-px overflow-hidden rounded-lg border",
        "max-sm:[&>div:last-child:nth-child(odd)]:col-span-2",
        { 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 5: "sm:grid-cols-5", 6: "sm:grid-cols-6" }[
          items.length
        ] ?? "",
        className,
      )}
    >
      {items.map((it) => (
        <div key={it.label} className="bg-surface px-4 py-3">
          <dt className="t-meta">{it.label}</dt>
          <dd className="num mt-0.5 text-[1.375rem] leading-tight font-bold">{it.value}</dd>
          {it.note ? <dd className="t-meta mt-0.5">{it.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
