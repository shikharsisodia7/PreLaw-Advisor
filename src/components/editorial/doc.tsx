import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * Long-form resource pages (guides, methodology, policies). The portal pattern: a colored band
 * opens the page, then a sticky "On this page" list sits beside the text on desktop and folds
 * into a disclosure at the top on phones. Sections are separated by hairline rules, not boxes.
 */

export type TocItem = { id: string; label: ReactNode };
export type SectionNavLink = { href: string; label: string };

const tocLink =
  "block border-l-2 py-1.5 pl-4 text-[0.9375rem] leading-snug transition-colors hover:border-primary hover:text-primary";

/** The list of sections on the current page. */
export function OnThisPage({
  items,
  title = "On this page",
  className,
}: Readonly<{
  items: TocItem[];
  title?: string;
  className?: string;
}>) {
  if (!items.length) return null;
  return (
    <nav aria-label={title} className={className}>
      <p className="t-label text-fg">{title}</p>
      <ul className="mt-3">
        {items.map((it) => (
          <li key={it.id}>
            <a href={`#${it.id}`} className={cn(tocLink, "border-border text-fg-muted")}>
              {it.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Links between sibling pages (for example the About pages); the current page is marked. */
export function SectionNav({
  title,
  links,
  current,
  label,
  className,
}: Readonly<{
  title: string;
  links: SectionNavLink[];
  current?: string;
  /** Accessible name for the landmark when the visible title is not unique on the page. */
  label?: string;
  className?: string;
}>) {
  return (
    <nav aria-label={label ?? title} className={className}>
      <p className="t-label text-fg">{title}</p>
      <ul className="mt-3">
        {links.map((l) => {
          const active = l.href === current;
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  tocLink,
                  active ? "border-primary text-fg font-bold" : "border-border text-fg-muted",
                )}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Two columns on desktop: a sticky sidebar (sibling-page links and/or the page's sections) and
 * the text. On phones the section list becomes a disclosure above the text.
 */
export function DocLayout({
  toc = [],
  tocTitle = "On this page",
  nav,
  children,
  className,
}: Readonly<{
  toc?: TocItem[];
  tocTitle?: string;
  /** Rendered above the section list in the sidebar, e.g. a `SectionNav`. */
  nav?: ReactNode;
  children: ReactNode;
  className?: string;
}>) {
  const hasSidebar = toc.length > 0 || !!nav;
  return (
    <div className={cn("page-x py-10 sm:py-14", className)}>
      <div
        className={cn("grid gap-x-16 gap-y-8", hasSidebar && "lg:grid-cols-[15rem_minmax(0,1fr)]")}
      >
        {hasSidebar ? (
          <aside className="hidden lg:block">
            <div className="sticky top-28 space-y-8">
              {nav}
              <OnThisPage items={toc} title={tocTitle} />
            </div>
          </aside>
        ) : null}
        <div className="min-w-0">
          {toc.length ? (
            <details className="group border-border bg-surface mb-8 rounded-lg border lg:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
                {tocTitle}
                <ChevronDown
                  className="h-4 w-4 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <OnThisPage
                items={toc}
                title={tocTitle}
                className="border-border border-t px-4 pt-1 pb-3 [&>p]:sr-only"
              />
            </details>
          ) : null}
          <div className="max-w-[46rem]">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Body text for long-form pages: comfortable measure and spacing between blocks. Lists without
 * their own classes get markers; a list with classes keeps its own styling.
 */
export const docText =
  "space-y-4 text-[1.0625rem] leading-[1.7] [&>ol:not([class])]:list-decimal [&>ol:not([class])]:space-y-2 [&>ol:not([class])]:pl-5 [&>ul:not([class])]:list-disc [&>ul:not([class])]:space-y-2 [&>ul:not([class])]:pl-5 [&>:is(ul,ol):not([class])>li]:pl-1 [&>:is(ul,ol):not([class])>li]:marker:text-primary";

/** One section of a long-form page: a heading under a hairline rule, then body text. */
export function DocSection({
  id,
  title,
  children,
  className,
  bodyClassName,
}: Readonly<{
  id: string;
  title: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}>) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className={cn(
        "border-border border-t pt-8 pb-10 first:border-t-0 first:pt-0 last:pb-0 [:not(section)+&]:border-t-0 [:not(section)+&]:pt-0",
        className,
      )}
    >
      <h2 id={`${id}-h`} className="t-h2">
        {title}
      </h2>
      <div className={cn("mt-4", docText, bodyClassName)}>{children}</div>
    </section>
  );
}

/** A short lead paragraph that opens a long-form page, above its first section. */
export function DocLead({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return <p className={cn("t-lead text-fg-muted mb-10", className)}>{children}</p>;
}

/** A note that frames the whole page (source, independence). Left-ruled, not boxed. */
export function DocNote({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div
      className={cn(
        "border-border bg-surface-muted mb-10 rounded-md border px-5 py-4 text-[0.9375rem] leading-relaxed",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The four About pages, shown as sibling links on each of them. */
export const ABOUT_LINKS: SectionNavLink[] = [
  { href: "/about", label: "About PreLaw Advisor" },
  { href: "/methodology", label: "Data & methodology" },
  { href: "/for-advisors", label: "For pre-law advisors" },
  { href: "/for-institutions", label: "For law schools & institutions" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms of use" },
];
