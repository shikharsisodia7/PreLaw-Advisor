"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type AdminLink = { href: string; label: string; exact?: boolean };
export type AdminGroup = { key: string; label: string; links: AdminLink[] };

/**
 * The console's sections, grouped the way an administrator works: review incoming changes, check
 * data health, run the pipeline, review Experience Finder listings, manage user and advisor
 * roles, and read the audit and revision history. The first link of a group is where its tab leads.
 */
export const ADMIN_GROUPS: AdminGroup[] = [
  {
    key: "overview",
    label: "Overview",
    links: [{ href: "/admin", label: "Overview", exact: true }],
  },
  {
    key: "review",
    label: "Review",
    links: [
      { href: "/admin/changes", label: "Review queue" },
      { href: "/admin/issues", label: "Issue reports" },
      { href: "/admin/overrides", label: "Overrides" },
    ],
  },
  {
    key: "health",
    label: "Data health",
    links: [
      { href: "/admin/health", label: "Coverage" },
      { href: "/admin/unresolved", label: "Unresolved" },
      { href: "/admin/problems", label: "Problems" },
      { href: "/admin/crawl", label: "Crawl health" },
    ],
  },
  {
    key: "pipeline",
    label: "Pipeline",
    links: [
      { href: "/admin/jobs", label: "Data jobs" },
      { href: "/admin/runs", label: "Ingestion runs" },
      { href: "/admin/sources", label: "Sources" },
    ],
  },
  {
    key: "experience",
    label: "Experience Finder",
    links: [
      { href: "/admin/opportunities", label: "Listings & candidates" },
      { href: "/admin/opportunity-sources", label: "Opportunity sources" },
    ],
  },
  {
    key: "scholarships",
    label: "Scholarships",
    links: [{ href: "/admin/scholarships", label: "Scholarship records" }],
  },
  {
    key: "resources",
    label: "Resource Library",
    links: [{ href: "/admin/resources", label: "Resources & links" }],
  },
  {
    key: "people",
    label: "Users",
    links: [
      { href: "/admin/users", label: "Users and roles" },
      { href: "/admin/advisors", label: "Advisors" },
    ],
  },
  {
    key: "audit",
    label: "Audit log",
    links: [
      { href: "/admin/audit", label: "Audit log" },
      { href: "/admin/revisions", label: "Revision history" },
    ],
  },
];

function active(pathname: string, l: AdminLink) {
  return l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
}

/** Groups the signed-in person may open; data reviewers see only Experience Finder. */
function visibleGroups(allowed: string[] | null): AdminGroup[] {
  if (!allowed) return ADMIN_GROUPS;
  const set = new Set(allowed);
  return ADMIN_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => set.has(l.href)) })).filter(
    (g) => g.links.length > 0,
  );
}

/**
 * The admin console frame: a tab bar of sections under the site header, a row of page tabs for
 * the current section, then one white panel on the light gray field. It is navigation only;
 * every page and action re-checks the role on the server.
 */
export function AdminFrame({
  allowed,
  roleLabel,
  children,
}: Readonly<{
  /** Hrefs this person may open, or null for every page (administrators). */
  allowed: string[] | null;
  roleLabel: string;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const groups = visibleGroups(allowed);
  const group = groups.find((g) => g.links.some((l) => active(pathname, l))) ?? null;
  return (
    <div className="bg-band min-h-[60vh]">
      <nav
        aria-label="Admin sections"
        className="bg-surface border-border sticky top-[4.25rem] z-30 border-b lg:top-[6.75rem]"
      >
        <div className="mx-auto flex w-full max-w-[var(--container-page)] items-center gap-3 px-2 sm:px-5">
          <ul className="portal-tabs flex min-w-0 flex-1 overflow-x-auto">
            {groups.map((g) => (
              <li key={g.key} className="shrink-0">
                <Link
                  href={g.links[0]!.href}
                  aria-current={group?.key === g.key ? "page" : undefined}
                  className="portal-tab text-fg-muted hover:text-fg flex h-12 items-center px-3 text-[0.9375rem] font-semibold whitespace-nowrap sm:px-4"
                >
                  {g.label}
                </Link>
              </li>
            ))}
          </ul>
          <span className="t-meta hidden shrink-0 pr-1 font-semibold md:inline">{roleLabel}</span>
        </div>
      </nav>
      <div className="mx-auto w-full max-w-[var(--container-page)] min-w-0 px-4 pt-5 pb-20 sm:px-8 lg:pt-7">
        {group && group.links.length > 1 ? (
          <nav aria-label={`${group.label} pages`} className="mb-4">
            <ul className="flex flex-wrap gap-2">
              {group.links.map((l) => {
                const on = active(pathname, l);
                return (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "inline-flex h-9 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap",
                        on
                          ? "border-fg bg-fg text-bg"
                          : "border-border-strong bg-surface text-fg hover:border-fg",
                      )}
                    >
                      {l.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
        <div className="bg-surface border-border min-w-0 rounded-lg border px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {children}
        </div>
      </div>
    </div>
  );
}
