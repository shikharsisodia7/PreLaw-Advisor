"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  isActiveLink,
  WORKSPACE_GROUPS,
  type WorkspaceGroup,
  type WorkspaceLink,
} from "@/components/layout/nav-data";

function currentLink(pathname: string, groups: WorkspaceGroup[]) {
  for (const g of groups) for (const l of g.links) if (isActiveLink(pathname, l)) return { g, l };
  return null;
}

function Groups({
  groups,
  pathname,
  onNavigate,
}: {
  groups: WorkspaceGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const link = (l: WorkspaceLink) => (
    <li key={l.href}>
      <Link
        href={l.href}
        onClick={onNavigate}
        aria-current={isActiveLink(pathname, l) ? "page" : undefined}
        className="ws-link text-fg-muted hover:bg-surface hover:text-fg block rounded-sm px-3 py-1.5 text-[0.9375rem]"
      >
        {l.label}
      </Link>
    </li>
  );
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`ws-${g.key}`} className="mb-5 last:mb-0">
          <h2 id={`ws-${g.key}`} className="t-eyebrow text-fg-muted mb-1.5 px-3 text-[0.6875rem]">
            {g.label}
          </h2>
          <ul className="space-y-0.5">{g.links.map(link)}</ul>
        </section>
      ))}
    </>
  );
}

/**
 * Workspace navigation. On wide screens a sticky sidebar lists every workspace page by group;
 * on narrow screens the same list sits behind one disclosure that names the current page.
 */
export function WorkspaceNav({ advisor = false }: { advisor?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  const groups: WorkspaceGroup[] = advisor
    ? [
        ...WORKSPACE_GROUPS,
        {
          key: "portal",
          label: "For advisors",
          links: [{ href: "/advisor-portal", label: "Advisor portal" }],
        },
      ]
    : WORKSPACE_GROUPS;
  const here = currentLink(pathname, groups);

  return (
    <>
      <nav
        aria-label="Workspace"
        className="sticky top-[calc(var(--header-h,5.5rem)+1.5rem)] hidden max-h-[calc(100dvh-var(--header-h,5.5rem)-3rem)] overflow-y-auto pr-2 pb-6 lg:block"
      >
        <Groups groups={groups} pathname={pathname} />
      </nav>
      <nav aria-label="Workspace" className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="ws-mobile-panel"
          onClick={() => setOpen((v) => !v)}
          className="border-border-strong bg-surface flex w-full items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-left"
        >
          <span className="min-w-0">
            <span className="t-eyebrow text-fg-muted block text-[0.6875rem]">
              {here ? here.g.label : "My workspace"}
            </span>
            <span className="block truncate font-semibold">
              {here ? here.l.label : "Workspace menu"}
            </span>
          </span>
          <ChevronDown
            className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
          <span className="sr-only">{open ? "Hide workspace menu" : "Show workspace menu"}</span>
        </button>
        <div
          id="ws-mobile-panel"
          hidden={!open}
          className="border-border bg-band-warm mt-2 rounded-md border px-1 py-4"
        >
          <Groups groups={groups} pathname={pathname} onNavigate={() => setOpen(false)} />
        </div>
      </nav>
    </>
  );
}
