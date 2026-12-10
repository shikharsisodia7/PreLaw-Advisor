"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { NavGroup } from "./nav-data";

/**
 * Primary navigation for wide screens. Each group is a disclosure: a button that shows and
 * hides a panel of links. Links are ordinary anchors, so the menu needs no roving focus, and
 * every destination is also reachable from the footer without JavaScript.
 */
export function DesktopNav({ groups }: Readonly<{ groups: NavGroup[] }>) {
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

  // The directory has its own top-level link, so it does not also mark the Explore menu.
  const isCurrent = (g: NavGroup) =>
    g.links.some(
      (l) => l.href !== "/schools" && (pathname === l.href || pathname.startsWith(`${l.href}/`)),
    );

  return (
    <nav
      ref={ref}
      aria-label="Primary"
      className="hidden items-stretch lg:flex"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      <Link
        href="/schools"
        aria-current={
          pathname === "/schools" || pathname.startsWith("/schools/") ? "page" : undefined
        }
        className="hover:text-primary relative mr-2 inline-flex items-center px-3 text-[0.875rem] font-bold tracking-[0.1em] whitespace-nowrap uppercase aria-[current=page]:shadow-[inset_0_-3px_0_var(--primary)]"
      >
        Law Schools
      </Link>
      {groups.map((g) => {
        const expanded = open === g.key;
        return (
          <div key={g.key} className="relative flex">
            <button
              type="button"
              data-group={g.key}
              aria-expanded={expanded}
              aria-controls={`nav-panel-${g.key}`}
              onClick={() => setOpen(expanded ? null : g.key)}
              data-current={isCurrent(g) || undefined}
              className="hover:text-primary aria-expanded:text-primary relative inline-flex items-center gap-1 px-3 text-[0.9375rem] font-medium whitespace-nowrap data-[current]:font-bold data-[current]:shadow-[inset_0_-3px_0_var(--primary)]"
            >
              {g.label}
              <ChevronDown
                className={`h-4 w-4 fill-current transition-transform ${expanded ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
            <div
              id={`nav-panel-${g.key}`}
              hidden={!expanded}
              className="border-border bg-surface shadow-card border-t-primary absolute top-full left-0 z-50 w-[22rem] rounded-b-lg border border-t-[3px]"
            >
              <ul className="divide-border divide-y">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={pathname === l.href ? "page" : undefined}
                      onClick={() => setOpen(null)}
                      className="group hover:bg-band-warm block px-5 py-3.5"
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
    </nav>
  );
}
