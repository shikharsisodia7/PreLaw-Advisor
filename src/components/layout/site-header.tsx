import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { NAV_GROUPS, WORKSPACE_LINKS } from "./nav-data";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

/**
 * Site header: a solid bar with the wordmark, three navigation groups and the account
 * controls. It is opaque on purpose; page content never shows through it.
 */
export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  return (
    <header className="bg-bg border-border-strong sticky top-0 z-40 border-b [--header-h:4rem] lg:[--header-h:4.5rem]">
      <div aria-hidden className="bg-primary h-1" />
      <div className="page-x flex h-16 items-stretch gap-2 lg:h-[4.5rem]">
        <Link
          href="/"
          aria-label="PreLaw Advisor home"
          className="mr-4 flex shrink-0 items-center lg:mr-8"
        >
          <Wordmark />
        </Link>
        <DesktopNav groups={NAV_GROUPS} />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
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
                className="bg-primary text-on-primary hover:bg-primary-strong rounded-sm px-4 py-2.5 text-[0.9375rem] font-semibold"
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
