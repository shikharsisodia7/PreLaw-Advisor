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
export function DesktopNav({ groups }: { groups: NavGroup[] }) {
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

  const isCurrent = (g: NavGroup) =>
    g.links.some((l) => pathname === l.href || pathname.startsWith(`${l.href}/`));

  return (
    <nav
      ref={ref}
      aria-label="Primary"
      className="hidden items-center lg:flex"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
    >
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
              className="relative my-auto inline-flex h-8 items-center gap-1 rounded-md px-3 text-[0.8125rem] font-medium hover:bg-black/5 aria-expanded:bg-black/10 data-[current]:bg-black/[0.07]"
            >
              {g.label}
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-70 transition-transform ${expanded ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
            <div
              id={`nav-panel-${g.key}`}
              hidden={!expanded}
              className="border-border-strong bg-surface shadow-card absolute top-full left-0 z-50 mt-1 w-[21rem] rounded-lg border p-1"
            >
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={pathname === l.href ? "page" : undefined}
                      onClick={() => setOpen(null)}
                      className="group hover:aqua block rounded-md px-3 py-2"
                    >
                      <span className="block text-[0.875rem] font-semibold">{l.label}</span>
                      <span className="text-fg-muted mt-0.5 block text-[0.75rem] leading-snug group-hover:text-white/90">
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
