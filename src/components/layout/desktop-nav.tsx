"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { DIRECTORY_LINK, type NavGroup } from "./nav-data";

const pathOf = (href: string) => href.split(/[?#]/)[0]!;
const isUnder = (pathname: string, href: string) => {
  const p = pathOf(href);
  return pathname === p || pathname.startsWith(`${p}/`);
};

/**
 * A row of disclosure menus: each group is a button that shows and hides a panel of links
 * (the disclosure navigation pattern, so links stay ordinary anchors with no roving focus).
 * Escape closes the open panel and returns focus to its button; clicking elsewhere, moving
 * focus out or following a link closes it too.
 */
function MenuRow({
  groups,
  label,
  variant,
  before,
  after,
}: Readonly<{
  groups: NavGroup[];
  label: string;
  variant: "primary" | "utility";
  before?: ReactNode;
  after?: ReactNode;
}>) {
  const [open, setOpen] = useState<string | null>(null);
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);

  // Close whenever the route changes (adjusting state during render, not in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(null);
  }

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const button = ref.current?.querySelector<HTMLButtonElement>(`[data-group="${open}"]`);
      setOpen(null);
      button?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = (g: NavGroup) =>
    g.links.some((l) => l.href !== DIRECTORY_LINK.href && isUnder(pathname, l.href));

  return (
    <nav
      ref={ref}
      aria-label={label}
      className={cn("flex items-stretch", variant === "primary" ? "h-full" : "h-full gap-1")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      {before}
      {groups.map((g, i) => {
        const expanded = open === g.key;
        const alignRight = variant === "utility" || i >= groups.length - 2;
        return (
          <div key={g.key} className="relative flex">
            <button
              type="button"
              data-group={g.key}
              aria-expanded={expanded}
              aria-controls={`menu-${g.key}`}
              onClick={() => setOpen(expanded ? null : g.key)}
              data-current={(variant === "primary" && current(g)) || undefined}
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap",
                variant === "primary"
                  ? "nav-item px-2 text-[0.9375rem] font-medium 2xl:px-3.5"
                  : "utility-item rounded-full px-3 text-[0.875rem] font-semibold",
              )}
            >
              {g.short ? (
                <>
                  <span className="min-[1440px]:hidden" aria-hidden>
                    {g.short}
                  </span>
                  <span className="sr-only min-[1440px]:not-sr-only min-[1440px]:whitespace-nowrap">
                    {g.label}
                  </span>
                </>
              ) : (
                g.label
              )}
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none",
                  expanded && "rotate-180",
                )}
                aria-hidden
              />
            </button>
            <div
              id={`menu-${g.key}`}
              hidden={!expanded}
              className={cn(
                "border-border bg-surface text-fg shadow-card border-t-primary absolute top-full z-50 w-[23rem] rounded-b-lg border border-t-[3px]",
                alignRight ? "right-0" : "left-0",
              )}
            >
              <p className="t-eyebrow text-fg-muted border-border border-b px-5 pt-4 pb-3">
                {g.label}
              </p>
              <ul className="divide-border divide-y">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={pathname === pathOf(l.href) ? "page" : undefined}
                      onClick={() => setOpen(null)}
                      className="group hover:bg-band-warm aria-[current=page]:bg-primary-soft block px-5 py-3"
                    >
                      <span className="group-hover:text-primary block text-[0.9375rem] font-bold">
                        {l.label}
                      </span>
                      <span className="text-fg-muted mt-0.5 block text-[0.8125rem] leading-snug">
                        {l.description}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
      {after}
    </nav>
  );
}

/** Primary navigation for wide screens: the directory link, then the journey menus. */
export function DesktopNav({ groups }: Readonly<{ groups: NavGroup[] }>) {
  const pathname = usePathname();
  return (
    <div className="hidden h-full xl:flex">
      <MenuRow
        label="Primary"
        variant="primary"
        groups={groups}
        before={
          <Link
            href={DIRECTORY_LINK.href}
            aria-current={isUnder(pathname, DIRECTORY_LINK.href) ? "page" : undefined}
            className="nav-item mr-1 inline-flex items-center px-2 text-[0.8125rem] font-extrabold tracking-[0.12em] whitespace-nowrap uppercase 2xl:mr-2 2xl:px-3.5"
          >
            {DIRECTORY_LINK.label}
          </Link>
        }
      />
    </div>
  );
}

/** Audience menus and links in the utility bar. */
export function UtilityNav({
  groups,
  links,
}: Readonly<{ groups: NavGroup[]; links: { href: string; label: string }[] }>) {
  return (
    <MenuRow
      label="Audiences"
      variant="utility"
      groups={groups}
      after={links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="utility-item inline-flex items-center rounded-full px-3 text-[0.875rem] font-semibold whitespace-nowrap"
        >
          {l.label}
        </Link>
      ))}
    />
  );
}
