"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, Bell, ChevronDown, Circle, CircleCheck, CircleDashed } from "lucide-react";
import {
  isActiveLink,
  sectionFor,
  WORKSPACE_GROUPS,
  type SidebarMark,
  type SidebarState,
  type WorkspaceGroup,
  type WorkspaceLink,
} from "@/components/layout/nav-data";
import { cn } from "@/lib/cn";

/** Sections of one application record; the ids are anchors on the application page. */
export const APPLICATION_ANCHORS: { id: string; label: string }[] = [
  { id: "status", label: "Status & deadlines" },
  { id: "checklist", label: "Application checklist" },
  { id: "essays", label: "Essays" },
  { id: "recommendations", label: "Recommendations" },
  { id: "decision", label: "Decision & scholarships" },
  { id: "notes", label: "Notes" },
];

function withAdvisor(advisor: boolean): WorkspaceGroup[] {
  if (!advisor) return WORKSPACE_GROUPS;
  return WORKSPACE_GROUPS.map((g) =>
    g.key === "advising"
      ? {
          ...g,
          links: [...g.links, { href: "/advisor-portal", label: "Advisor portal", explorer: true }],
        }
      : g,
  );
}

/**
 * The portal tab bar under the site header: one tab per stage of the applicant's journey. On
 * narrow screens it scrolls sideways; the page itself never does.
 */
export function PortalTabs({
  advisor = false,
  alerts = 0,
}: Readonly<{
  advisor?: boolean;
  alerts?: number;
}>) {
  const pathname = usePathname();
  const groups = withAdvisor(advisor);
  const here = sectionFor(pathname, groups);
  return (
    <nav
      aria-label="Portal sections"
      className="bg-surface border-border sticky top-[4.25rem] z-30 border-b lg:top-[6.75rem]"
    >
      <div className="mx-auto flex w-full max-w-[var(--container-page)] items-center pr-3 sm:pr-6">
        <ul className="portal-tabs flex min-w-0 flex-1 overflow-x-auto px-2 sm:px-5">
          {groups
            .filter((g) => g.tab !== false)
            .map((g) => (
              <li key={g.key} className="shrink-0">
                <Link
                  href={g.href}
                  aria-current={here?.key === g.key ? "page" : undefined}
                  className="portal-tab text-fg-muted hover:text-fg flex h-12 items-center px-3 text-[0.9375rem] font-semibold whitespace-nowrap sm:px-4"
                >
                  {g.label}
                </Link>
              </li>
            ))}
        </ul>
        <Link
          href="/notifications"
          aria-current={pathname === "/notifications" ? "page" : undefined}
          className="hover:bg-band aria-[current=page]:bg-primary-soft relative ml-2 inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold"
        >
          <Bell className="h-[1.125rem] w-[1.125rem]" aria-hidden />
          <span className="hidden md:inline">Notifications</span>
          <span className="sr-only md:hidden">Notifications</span>
          {alerts ? (
            <span className="bg-primary text-on-primary num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold">
              {alerts > 99 ? "99+" : alerts}
              <span className="sr-only"> open</span>
            </span>
          ) : null}
        </Link>
      </div>
    </nav>
  );
}

function Mark({ mark }: Readonly<{ mark: SidebarMark }>) {
  if (mark === "complete")
    return (
      <>
        <CircleCheck className="text-success h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden />
        <span className="sr-only"> (complete)</span>
      </>
    );
  if (mark === "started")
    return (
      <>
        <CircleDashed className="text-warning h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden />
        <span className="sr-only"> (started)</span>
      </>
    );
  return (
    <>
      <Circle className="text-border-strong h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden />
      <span className="sr-only"> (not started)</span>
    </>
  );
}

/** After a link's label: an outbound arrow for the public explorer, or how many entries exist. */
function LinkTrailer({
  explorer,
  count,
}: Readonly<{ explorer: boolean; count: number | undefined }>) {
  if (explorer) {
    return (
      <>
        <ArrowUpRight className="text-fg-muted h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only"> (public explorer)</span>
      </>
    );
  }
  if (!count) return null;
  return (
    <>
      <span aria-hidden className="num text-fg-muted text-xs font-semibold">
        {count}
      </span>
      <span className="sr-only"> ({count} entered)</span>
    </>
  );
}

function applicationMark(complete: boolean, done: number): SidebarMark {
  if (complete) return "complete";
  return done > 0 ? "started" : "empty";
}

function SidebarLink({
  link,
  pathname,
  state,
  onNavigate,
}: Readonly<{
  link: WorkspaceLink;
  pathname: string;
  state: SidebarState;
  onNavigate?: () => void;
}>) {
  const mark = state.marks[link.href];
  const count = state.counts[link.href];
  return (
    <li>
      <Link
        href={link.href}
        onClick={onNavigate}
        aria-current={!link.explorer && isActiveLink(pathname, link) ? "page" : undefined}
        className="ws-link text-fg hover:bg-band flex items-center gap-2.5 rounded-r-md px-3 py-2 text-[0.9375rem]"
      >
        {mark ? <Mark mark={mark} /> : null}
        <span className="min-w-0 flex-1">{link.label}</span>
        <LinkTrailer explorer={!!link.explorer} count={count} />
      </Link>
    </li>
  );
}

function ApplicationList({
  state,
  pathname,
  onNavigate,
}: Readonly<{
  state: SidebarState;
  pathname: string;
  onNavigate?: () => void;
}>) {
  if (!state.applications.length) return null;
  return (
    <div className="border-border mt-5 border-t pt-4">
      <h3 className="t-eyebrow text-fg-muted px-3 text-[0.6875rem]">Schools you are applying to</h3>
      <ul className="mt-2 space-y-0.5">
        {state.applications.map((a) => {
          const href = `/applications/${a.id}`;
          const current = pathname === href;
          const complete = a.applicable > 0 && a.done === a.applicable;
          return (
            <li key={a.id}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={current ? "page" : undefined}
                className="ws-link text-fg hover:bg-band flex items-start gap-2.5 rounded-r-md px-3 py-2 text-[0.9375rem]"
              >
                <Mark mark={applicationMark(complete, a.done)} />
                <span className="min-w-0 flex-1 leading-snug">{a.schoolName}</span>
                <span className="num text-fg-muted text-xs font-semibold whitespace-nowrap">
                  {a.applicable ? `${a.done}/${a.applicable}` : "—"}
                  <span className="sr-only"> checklist items done</span>
                </span>
              </Link>
              {current ? (
                <ul className="border-border mt-1 mb-2 ml-5 border-l">
                  {APPLICATION_ANCHORS.map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        onClick={onNavigate}
                        className="text-fg-muted hover:text-primary block px-3 py-1 text-sm"
                      >
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SidebarBody({
  group,
  pathname,
  state,
  onNavigate,
}: Readonly<{
  group: WorkspaceGroup;
  pathname: string;
  state: SidebarState;
  onNavigate?: () => void;
}>) {
  return (
    <>
      <ul className="space-y-0.5">
        {group.links.map((l) => (
          <SidebarLink
            key={l.href}
            link={l}
            pathname={pathname}
            state={state}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
      {group.key === "applications" ? (
        <ApplicationList state={state} pathname={pathname} onNavigate={onNavigate} />
      ) : null}
    </>
  );
}

/**
 * The section sidebar: the current section's pages, with completion marks and counts drawn from
 * what the student has entered. On narrow screens it folds into one disclosure that names the
 * current page.
 */
function SectionSidebar({
  group,
  pathname,
  state,
}: Readonly<{
  group: WorkspaceGroup;
  pathname: string;
  state: SidebarState;
}>) {
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  const current =
    group.links.find((l) => !l.explorer && isActiveLink(pathname, l)) ??
    state.applications
      .filter((a) => pathname === `/applications/${a.id}`)
      .map((a) => ({ label: a.schoolName }))[0];
  return (
    <>
      <nav
        aria-label="Workspace"
        className="sticky top-[10rem] hidden max-h-[calc(100dvh-11rem)] self-start overflow-y-auto pb-6 lg:block"
      >
        <h2 className="text-[1.0625rem] font-bold">{group.label}</h2>
        <p className="t-meta mt-1 mb-4">{group.description}</p>
        <SidebarBody group={group} pathname={pathname} state={state} />
      </nav>
      <nav aria-label="Workspace" className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="ws-mobile-panel"
          onClick={() => setOpen((v) => !v)}
          className="border-border bg-surface flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left"
        >
          <span className="min-w-0">
            <span className="t-eyebrow text-fg-muted block text-[0.6875rem]">{group.label}</span>
            <span className="block truncate font-semibold">
              {current ? current.label : "Pages in this section"}
            </span>
          </span>
          <ChevronDown
            className={cn("h-5 w-5 shrink-0 transition-transform", open && "rotate-180")}
            aria-hidden
          />
          <span className="sr-only">{open ? "Hide section pages" : "Show section pages"}</span>
        </button>
        <div
          id="ws-mobile-panel"
          hidden={!open}
          className="border-border bg-surface mt-2 rounded-lg border py-3 pr-2"
        >
          <SidebarBody
            group={group}
            pathname={pathname}
            state={state}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </nav>
    </>
  );
}

/**
 * The workspace frame: the portal tab bar, then the section sidebar beside a white content
 * panel on the light gray field. The dashboard has no sidebar and uses the full width.
 */
export function WorkspaceFrame({
  advisor = false,
  state,
  children,
}: Readonly<{
  advisor?: boolean;
  state: SidebarState;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const groups = withAdvisor(advisor);
  const group = sectionFor(pathname, groups);
  const sidebar = group && group.key !== "dashboard";
  return (
    <div className="bg-band">
      <PortalTabs advisor={advisor} alerts={state.alerts} />
      <div
        className={cn(
          "mx-auto grid w-full max-w-[var(--container-page)] min-w-0 gap-x-8 gap-y-4 px-5 pt-5 pb-20 sm:px-8 lg:pt-8",
          "grid-cols-[minmax(0,1fr)]",
          sidebar && "lg:grid-cols-[15.5rem_minmax(0,1fr)]",
        )}
      >
        {sidebar ? <SectionSidebar group={group} pathname={pathname} state={state} /> : null}
        <div
          className={cn(
            "min-w-0",
            // The dashboard lays out its own panels on the gray field.
            group?.key === "dashboard"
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
