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
 * Site header: one opaque white bar under a red rule. The seal and name sit at the left, the
 * directory link and three menus follow, and the search field and account controls sit at the
 * right. Page content never shows through it.
 */
export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  return (
    <header className="bg-bg border-border-strong sticky top-0 z-40 border-b [--header-h:5.25rem] lg:[--header-h:5.5rem]">
      <div aria-hidden className="bg-primary h-1.5" />
      <div className="page-x flex h-[4.25rem] items-center gap-2 lg:h-[4.5rem]">
        <Link
          href="/"
          aria-label="PreLaw Advisor home"
          className="mr-3 flex shrink-0 items-center lg:mr-6"
        >
          <Wordmark />
        </Link>
        <DesktopNav groups={NAV_GROUPS} />
        <div className="ml-auto flex items-center gap-1.5">
          <form action="/schools" method="get" role="search" className="hidden 2xl:block">
            <label htmlFor="toolbar-q" className="sr-only">
              Search law schools
            </label>
            <div className="relative">
              <Search
                className="text-fg-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                id="toolbar-q"
                name="q"
                type="search"
                placeholder="Search schools"
                className="border-border-strong bg-surface text-fg placeholder:text-fg-muted h-10 w-56 rounded-md border py-0 pr-3 pl-9 text-sm"
              />
            </div>
          </form>
          {user ? (
            <Link
              href="/dashboard"
              className="text-fg hover:text-primary hidden px-3 py-2 text-[0.9375rem] font-semibold lg:inline-block"
            >
              My Workspace
            </Link>
          ) : null}
          {admin ? (
            <Link
              href="/admin"
              className="text-fg-muted hover:text-primary hidden px-3 py-2 text-[0.9375rem] font-semibold lg:inline-block"
            >
              Admin
            </Link>
          ) : null}
          <ThemeToggle />
          {user ? (
            <UserMenu name={user.name || user.email} email={user.email} />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/sign-in"
                className="text-fg hover:text-primary px-3 py-2 text-[0.9375rem] font-semibold"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="pill-dark inline-flex h-10 items-center rounded-md px-4 text-[0.9375rem] font-bold hover:opacity-90"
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
