"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { DIRECTORY_LINK, type NavGroup } from "./nav-data";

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
  audiences,
  workspace,
}: Readonly<{
  signedIn: boolean;
  admin: boolean;
  groups: NavGroup[];
  audiences: NavGroup[];
  workspace: NavItem[];
}>) {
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
        className="text-fg aria-[current=page]:text-primary border-border block border-b py-3 text-[1.0625rem] font-semibold"
      >
        {n.label}
      </Link>
    </li>
  );

  return (
    <div className="xl:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        onClick={() => setOpen((v) => !v)}
        className="nav-pill-outline inline-flex h-10 w-10 items-center justify-center rounded-full"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>
      {open ? (
        <div
          id="mobile-nav-panel"
          ref={panelRef}
          className="bg-bg text-fg fixed inset-x-0 top-[var(--header-h,4.5rem)] bottom-0 z-40 overflow-y-auto px-5 pt-2 pb-12"
        >
          <nav aria-label="Mobile">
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
            ) : null}
            <ul className="mt-4">
              {link({ href: DIRECTORY_LINK.href, label: DIRECTORY_LINK.label })}
            </ul>
            {[...groups, ...audiences].map((g) => (
              <section key={g.key} aria-labelledby={`m-${g.key}`} className="mt-6">
                <h2 id={`m-${g.key}`} className="t-eyebrow text-primary">
                  {g.label}
                </h2>
                <ul className="mt-1">{g.links.map(link)}</ul>
              </section>
            ))}
            {signedIn ? null : (
              <div className="mt-8 grid gap-3">
                <Link
                  href="/sign-up"
                  className="pill-dark rounded-full px-4 py-3 text-center font-bold"
                >
                  Create an account
                </Link>
                <Link
                  href="/sign-in"
                  className="pill-outline rounded-full px-4 py-3 text-center font-bold"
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
