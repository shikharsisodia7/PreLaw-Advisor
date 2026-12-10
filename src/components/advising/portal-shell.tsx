"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** The Advisor Portal's sections. Each tab is a real route under /advisor-portal. */
export const PORTAL_TABS: { href: string; label: string; exact?: boolean }[] = [
  { href: "/advisor-portal", label: "Overview", exact: true },
  { href: "/advisor-portal/students", label: "Students" },
  { href: "/advisor-portal/appointments", label: "Appointments" },
  { href: "/advisor-portal/events", label: "Events" },
  { href: "/advisor-portal/resources", label: "Resources" },
  { href: "/advisor-portal/reports", label: "Reports" },
  { href: "/advisor-portal/invitations", label: "Invitations" },
  { href: "/advisor-portal/profile", label: "Profile" },
];

function isActive(pathname: string, t: (typeof PORTAL_TABS)[number]) {
  return t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
}

/** Pages that lay out their own panels on the gray field (no single white content panel). */
function ownsLayout(pathname: string) {
  return pathname === "/advisor-portal" || pathname.startsWith("/advisor-portal/students/");
}

/**
 * The Advisor Portal frame, matching the student workspace: a portal tab bar under the site
 * header, then the light gray field. The overview and a student's record lay out their own white
 * panels; every other page sits in one white content panel. Navigation only: every page and
 * action re-checks the advisor role on the server.
 */
export function AdvisorPortalFrame({
  identity,
  children,
}: Readonly<{
  /** "Display name · Role", shown beside the tabs on wide screens. */
  identity: string;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const bare = ownsLayout(pathname);
  return (
    <div className="bg-band min-h-[60vh]">
      <nav
        aria-label="Advisor Portal"
        className="bg-surface border-border sticky top-[4.25rem] z-30 border-b lg:top-[6.75rem]"
      >
        <div className="mx-auto flex w-full max-w-[var(--container-page)] items-center gap-3 px-2 sm:px-5">
          <ul className="portal-tabs flex min-w-0 flex-1 overflow-x-auto">
            {PORTAL_TABS.map((t) => (
              <li key={t.href} className="shrink-0">
                <Link
                  href={t.href}
                  aria-current={isActive(pathname, t) ? "page" : undefined}
                  className="portal-tab text-fg-muted hover:text-fg flex h-12 items-center px-3 text-[0.9375rem] font-semibold whitespace-nowrap sm:px-4"
                >
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden shrink-0 items-center gap-4 pr-1 xl:flex">
            <span className="t-meta max-w-[16rem] truncate font-semibold">{identity}</span>
            <Link
              href="/dashboard"
              className="text-primary hover:text-primary-strong inline-flex items-center gap-1 text-sm font-semibold hover:underline"
            >
              My workspace
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </nav>
      <div className="mx-auto w-full max-w-[var(--container-page)] min-w-0 px-4 pt-5 pb-20 sm:px-8 lg:pt-8">
        <div
          className={cn(
            "min-w-0",
            bare
              ? ""
              : "bg-surface border-border rounded-lg border px-4 py-6 sm:px-7 sm:py-8 lg:px-9",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
