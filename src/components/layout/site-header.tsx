import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { MobileNav } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export const PUBLIC_NAV = [
  { href: "/schools", label: "Schools" },
  { href: "/compare", label: "Compare" },
  { href: "/methodology", label: "Data & methods" },
];

export const APP_NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/saved", label: "Saved schools" },
  { href: "/applications", label: "Applications" },
  { href: "/essays", label: "Essays" },
  { href: "/recommenders", label: "Recommenders" },
  { href: "/deadlines", label: "Deadlines" },
  { href: "/documents", label: "Documents" },
  { href: "/costs", label: "Costs & offers" },
  { href: "/advisor", label: "Advisor" },
];

export async function SiteHeader() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).has("admin") : false;
  return (
    <header className="border-border bg-bg/92 supports-[backdrop-filter]:bg-bg/80 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="PreLaw Advisor home" className="rounded-md">
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 lg:flex">
          {PUBLIC_NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="text-fg-muted hover:bg-surface-muted hover:text-fg rounded-md px-3 py-2 text-sm font-medium"
            >
              {n.label}
            </Link>
          ))}
          {user ? (
            <Link
              href="/dashboard"
              className="text-fg-muted hover:bg-surface-muted hover:text-fg rounded-md px-3 py-2 text-sm font-medium"
            >
              My workspace
            </Link>
          ) : null}
          {admin ? (
            <Link
              href="/admin"
              className="text-fg-muted hover:bg-surface-muted hover:text-fg rounded-md px-3 py-2 text-sm font-medium"
            >
              Admin
            </Link>
          ) : null}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <UserMenu name={user.name || user.email} email={user.email} />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/sign-in"
                className="text-fg hover:bg-surface-muted rounded-md px-3 py-2 text-sm font-medium"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="bg-primary text-on-primary hover:bg-primary-strong rounded-lg px-3.5 py-2 text-sm font-medium"
              >
                Create account
              </Link>
            </div>
          )}
          <MobileNav signedIn={!!user} admin={admin} publicNav={PUBLIC_NAV} appNav={APP_NAV} />
        </div>
      </div>
    </header>
  );
}
