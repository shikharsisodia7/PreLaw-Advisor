"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import type { NavGroup } from "./nav-data";

type NavItem = { href: string; label: string };

/**
 * Navigation for narrow screens: one full-height panel listing every group, so nothing is
 * hidden behind a second tap. Focus moves into the panel when it opens and returns to the
 * button when it closes.
 */
export function MobileNav({
  signedIn,
  admin,
  groups,
  workspace,
}: {
  signedIn: boolean;
  admin: boolean;
  groups: NavGroup[];
  workspace: NavItem[];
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
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const link = (n: NavItem) => (
    <li key={n.href}>
      <Link
        href={n.href}
        aria-current={pathname === n.href ? "page" : undefined}
        className="text-fg aria-[current=page]:text-primary border-border block border-b py-3 font-serif text-[1.1875rem]"
      >
        {n.label}
      </Link>
    </li>
  );

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        onClick={() => setOpen((v) => !v)}
        className="text-fg border-fg inline-flex h-10 w-10 items-center justify-center border"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>
      {open ? (
        <div
          id="mobile-nav-panel"
          ref={panelRef}
          className="bg-bg border-rule fixed inset-x-0 top-[var(--header-h,4rem)] bottom-0 z-40 overflow-y-auto border-t-2 px-5 pt-2 pb-12"
        >
          <nav aria-label="Mobile">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`m-${g.key}`} className="mt-6">
                <h2 id={`m-${g.key}`} className="t-eyebrow text-primary">
                  {g.label}
                </h2>
                <ul className="mt-1">{g.links.map(link)}</ul>
              </section>
            ))}
            {signedIn ? (
              <section aria-labelledby="m-workspace" className="mt-6">
                <h2 id="m-workspace" className="t-eyebrow text-primary">
                  My workspace
                </h2>
                <ul className="mt-1">
                  {workspace.map(link)}
                  {admin ? link({ href: "/admin", label: "Admin" }) : null}
                </ul>
              </section>
            ) : (
              <div className="mt-8 grid gap-3">
                <Link
                  href="/sign-up"
                  className="bg-primary text-on-primary px-4 py-3 text-center font-semibold"
                >
                  Create account
                </Link>
                <Link
                  href="/sign-in"
                  className="border-fg border px-4 py-3 text-center font-semibold"
                >
                  Sign in
                </Link>
              </div>
            )}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
