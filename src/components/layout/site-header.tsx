import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { advisorProfiles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { CommandPalette } from "./command-palette";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { NAV_GROUPS, WORKSPACE_LINKS } from "./nav-data";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

/**
 * Site header, in two tiers as application portals arrange it: a slim red utility bar (search
 * and audience links) over a white navigation bar (seal and name, the directory, three menus,
 * and pill-shaped account actions). It is opaque and sticky; the workspace adds its own portal
 * tab bar beneath it.
 */
export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  // Advisor roles are not private student data; this only decides whether to show the link.
  const advisor = user
    ? (
        await getDb()
          .select({ id: advisorProfiles.userId })
          .from(advisorProfiles)
          .where(and(eq(advisorProfiles.userId, user.id), eq(advisorProfiles.status, "active")))
          .limit(1)
      ).length > 0
    : false;
  return (
    <header className="bg-bg border-border sticky top-0 z-40 border-b [--header-h:4.25rem] lg:[--header-h:6.75rem]">
      <div className="bg-utility text-on-utility hidden lg:block">
        <div className="page-x flex h-9 items-center justify-between gap-6 text-[0.8125rem]">
          <CommandPalette variant="utility" />
          <nav aria-label="Utility" className="flex items-center gap-1">
            {advisor ? (
              <Link
                href="/advisor-portal"
                className="rounded-full px-3 py-1 font-semibold hover:bg-white/15"
              >
                Advisor portal
              </Link>
            ) : null}
            {admin ? (
              <Link
                href="/admin"
                className="rounded-full px-3 py-1 font-semibold hover:bg-white/15"
              >
                Data administration
              </Link>
            ) : null}
            <Link href="/methodology" className="rounded-full px-3 py-1 hover:bg-white/15">
              Data &amp; methodology
            </Link>
            <Link href="/report" className="rounded-full px-3 py-1 hover:bg-white/15">
              Report an issue
            </Link>
          </nav>
        </div>
      </div>
      <div className="page-x flex h-[4.25rem] items-center gap-2 lg:h-[4.5rem]">
        <Link
          href="/"
          aria-label="PreLaw Advisor home"
          className="mr-3 flex shrink-0 items-center lg:mr-6"
        >
          <Wordmark />
        </Link>
        <DesktopNav groups={NAV_GROUPS} />
        <div className="ml-auto flex items-center gap-2">
          <span className="lg:hidden">
            <CommandPalette />
          </span>
          <ThemeToggle />
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="pill-dark hidden h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold whitespace-nowrap hover:opacity-90 xl:inline-flex"
              >
                My workspace
              </Link>
              <UserMenu name={user.name || user.email} email={user.email} />
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/sign-in"
                className="pill-outline hover:bg-fg hover:text-bg inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="pill-dark inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold hover:opacity-90"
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
    </header>
  );
}
