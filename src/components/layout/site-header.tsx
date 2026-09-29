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
 * Site header, in two tiers: a pale utility bar with the search field and secondary links, and
 * a white navigation bar with the wordmark, the directory link, three menus and the account
 * pills. It is opaque; page content never shows through it.
 */
export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  return (
    <header className="sticky top-0 z-40 [--header-h:6.5rem] lg:[--header-h:7rem]">
      <div className="bar-sky">
        <div className="page-x flex h-11 items-center gap-4">
          <form
            action="/schools"
            method="get"
            role="search"
            className="min-w-0 flex-1 sm:flex-none"
          >
            <label htmlFor="toolbar-q" className="sr-only">
              Search law schools
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#4d5366]"
                aria-hidden
              />
              <input
                id="toolbar-q"
                name="q"
                type="search"
                placeholder="Search"
                className="border-fg-muted h-8 w-full rounded-full border-2 bg-white py-0 pr-3 pl-9 text-sm text-[#161618] placeholder:text-[#4d5366] sm:w-72 lg:w-96"
              />
            </div>
          </form>
          <nav
            aria-label="Secondary"
            className="ml-auto hidden items-center gap-6 text-sm font-medium md:flex"
          >
            <Link href="/admissions-guide" className="hover:underline">
              Admissions guide
            </Link>
            <Link href="/methodology" className="hover:underline">
              Data &amp; methodology
            </Link>
            {user ? (
              <Link href="/dashboard" className="font-bold hover:underline">
                My workspace
              </Link>
            ) : null}
            {admin ? (
              <Link href="/admin" className="hover:underline">
                Admin
              </Link>
            ) : null}
          </nav>
          <ThemeToggle />
        </div>
      </div>
      <div className="bg-bg border-border border-b shadow-[0_2px_8px_rgb(22_30_60/0.08)]">
        <div className="page-x flex h-[4.25rem] items-center gap-2 lg:h-[4.5rem]">
          <Link
            href="/"
            aria-label="PreLaw Advisor home"
            className="mr-4 flex shrink-0 items-center lg:mr-8"
          >
            <Wordmark />
          </Link>
          <DesktopNav groups={NAV_GROUPS} />
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <UserMenu name={user.name || user.email} email={user.email} />
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/sign-in"
                  className="pill-dark inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold hover:opacity-85"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="pill-dark inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold hover:opacity-85"
                >
                  Create an account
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
      </div>
    </header>
  );
}
