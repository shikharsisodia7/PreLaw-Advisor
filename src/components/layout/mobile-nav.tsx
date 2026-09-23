"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";

type NavItem = { href: string; label: string };

export function MobileNav({
  signedIn,
  admin,
  publicNav,
  appNav,
}: {
  signedIn: boolean;
  admin: boolean;
  publicNav: NavItem[];
  appNav: NavItem[];
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close whenever the route changes (adjusting state during render, not in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const link = (n: NavItem) => (
    <Link
      key={n.href}
      href={n.href}
      aria-current={pathname === n.href ? "page" : undefined}
      className="text-fg hover:bg-surface-muted aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-strong block rounded-md px-3 py-2.5 text-base font-medium"
    >
      {n.label}
    </Link>
  );

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        onClick={() => setOpen((v) => !v)}
        className="border-border bg-surface text-fg inline-flex h-10 w-10 items-center justify-center rounded-lg border"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>
      {open ? (
        <div
          id="mobile-nav-panel"
          ref={panelRef}
          className="border-border bg-bg fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t px-4 pt-4 pb-10"
        >
          <nav aria-label="Mobile">
            <div className="space-y-1">{publicNav.map(link)}</div>
            {signedIn ? (
              <>
                <p className="text-fg-muted mt-6 mb-2 px-3 text-xs font-semibold tracking-wide uppercase">
                  My workspace
                </p>
                <div className="space-y-1">{appNav.map(link)}</div>
                <div className="mt-2 space-y-1">
                  {link({ href: "/profile", label: "Applicant profile" })}
                  {link({ href: "/settings", label: "Account settings" })}
                  {admin ? link({ href: "/admin", label: "Admin" }) : null}
                </div>
              </>
            ) : (
              <div className="mt-6 grid gap-2">
                <Link
                  href="/sign-in"
                  className="border-border-strong rounded-lg border px-4 py-2.5 text-center font-medium"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="bg-primary text-on-primary rounded-lg px-4 py-2.5 text-center font-medium"
                >
                  Create account
                </Link>
              </div>
            )}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
