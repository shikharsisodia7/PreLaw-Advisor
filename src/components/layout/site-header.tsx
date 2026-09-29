import Link from "next/link";
import { Search } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { NAV_GROUPS, WORKSPACE_LINKS } from "./nav-data";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

/**
 * Site header: a brushed-metal toolbar, as in a desktop browser. The wordmark sits at the left,
 * the three navigation groups follow as toolbar buttons, and a rounded search field and the
 * account controls sit at the right. It is opaque; page content never shows through it.
 */
export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  return (
    <header className="chrome sticky top-0 z-40 border-b [--header-h:3.25rem]">
      <div className="page-x flex h-[3.25rem] items-center gap-2">
        <Link
          href="/"
          aria-label="PreLaw Advisor home"
          className="mr-3 flex shrink-0 items-center lg:mr-5"
        >
          <Wordmark />
        </Link>
        <DesktopNav groups={NAV_GROUPS} />
        <div className="ml-auto flex items-center gap-1.5">
          <form action="/schools" method="get" role="search" className="hidden xl:block">
            <label htmlFor="toolbar-q" className="sr-only">
              Search law schools
            </label>
            <div className="relative">
              <Search
                className="text-fg-muted pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                aria-hidden
              />
              <input
                id="toolbar-q"
                name="q"
                type="search"
                placeholder="Search law schools"
                className="border-border-strong bg-surface placeholder:text-fg-muted h-7 w-52 rounded-full border py-0 pr-3 pl-8 text-[0.8125rem] shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]"
              />
            </div>
          </form>
          {user ? (
            <Link
              href="/dashboard"
              className="hidden rounded-md px-2.5 py-1 text-[0.8125rem] font-medium hover:bg-black/5 lg:inline-block"
            >
              My Workspace
            </Link>
          ) : null}
          {admin ? (
            <Link
              href="/admin"
              className="hidden rounded-md px-2.5 py-1 text-[0.8125rem] font-medium hover:bg-black/5 lg:inline-block"
            >
              Admin
            </Link>
          ) : null}
          <ThemeToggle />
          {user ? (
            <UserMenu name={user.name || user.email} email={user.email} />
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Link
                href="/sign-in"
                className="raised inline-flex h-7 items-center rounded-md px-3 text-[0.8125rem] font-medium hover:brightness-95"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="aqua inline-flex h-7 items-center rounded-md px-3 text-[0.8125rem] font-medium hover:brightness-95"
              >
                Create account
              </Link>
            </div>
          )}
          <MobileNav
            signedIn={!!user}
            admin={admin}
            groups={NAV_GROUPS}
            workspace={WORKSPACE_LINKS}
          />
        </div>
      </div>
    </header>
  );
}
