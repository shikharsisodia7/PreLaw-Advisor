import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { advisorProfiles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { CommandPalette } from "./command-palette";
import { DesktopNav, UtilityNav } from "./desktop-nav";
import { HeaderShell } from "./header-shell";
import { MobileNav } from "./mobile-nav";
import { NAV_GROUPS, UTILITY_GROUPS, WORKSPACE_LINKS } from "./nav-data";
import { SiteSearch } from "./site-search";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

/**
 * Site header, in two tiers as application portals arrange it: a light utility bar (a large
 * search field and the audience menus) over the navigation bar (seal and name, the directory,
 * the journey menus, and pill-shaped account actions). On the home page the navigation bar sits
 * on the photograph until the page scrolls (see HeaderShell).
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
  const roleLinks = [
    ...(advisor ? [{ href: "/advisor-portal", label: "Advisor portal" }] : []),
    ...(admin ? [{ href: "/admin", label: "Data administration" }] : []),
  ];
  return (
    <HeaderShell>
      <div className="utility-bar hidden xl:block">
        <div className="header-x flex h-12 items-center justify-between gap-6">
          <SiteSearch />
          <div className="flex h-full items-center gap-1">
            <UtilityNav
              groups={UTILITY_GROUPS}
              links={[...roleLinks, { href: "/methodology", label: "Data & methodology" }]}
            />
            <ThemeToggle />
          </div>
        </div>
      </div>
      <div className="nav-row">
        <div className="header-x flex h-[4.5rem] items-center gap-2">
          <Link
            href="/"
            aria-label="PreLaw Advisor home"
            className="mr-2 flex shrink-0 items-center 2xl:mr-6"
          >
            <Wordmark />
          </Link>
          <DesktopNav groups={NAV_GROUPS} />
          <div className="ml-auto flex items-center gap-2">
            <span className="xl:hidden">
              <CommandPalette />
            </span>
            <span className="xl:hidden">
              <ThemeToggle />
            </span>
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="nav-pill-solid hidden h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold whitespace-nowrap sm:inline-flex"
                >
                  My workspace
                </Link>
                <UserMenu name={user.name || user.email} email={user.email} />
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/sign-in"
                  className="nav-pill-outline inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold whitespace-nowrap"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="nav-pill-solid inline-flex h-10 items-center rounded-full px-5 text-[0.9375rem] font-bold whitespace-nowrap"
                >
                  Create an account
                </Link>
              </div>
            )}
            <MobileNav
              signedIn={!!user}
              admin={admin}
              groups={NAV_GROUPS}
              audiences={UTILITY_GROUPS}
              workspace={WORKSPACE_LINKS}
            />
          </div>
        </div>
      </div>
    </HeaderShell>
  );
}
