"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function UserMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initials = name
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");

  async function signOut() {
    setBusy(true);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={ref} className="relative hidden sm:block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="hover:bg-surface-muted inline-flex h-10 items-center gap-1.5 rounded-lg px-1.5"
      >
        <span className="bg-primary-soft text-primary-strong inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold">
          {initials || "?"}
        </span>
        <ChevronDown className="text-fg-muted h-4 w-4" aria-hidden />
        <span className="sr-only">Account menu</span>
      </button>
      {open ? (
        <div
          role="menu"
          className="border-border bg-surface shadow-card absolute right-0 mt-2 w-64 rounded-xl border p-2"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="text-fg-muted truncate text-xs">{email}</p>
          </div>
          <div className="bg-border my-1 h-px" />
          {[
            ["/dashboard", "Dashboard"],
            ["/profile", "Applicant profile"],
            ["/settings", "Account settings"],
          ].map(([href, label]) => (
            <Link
              key={href}
              role="menuitem"
              href={href!}
              onClick={() => setOpen(false)}
              className="hover:bg-surface-muted block rounded-md px-3 py-2 text-sm"
            >
              {label}
            </Link>
          ))}
          <button
            role="menuitem"
            type="button"
            disabled={busy}
            onClick={signOut}
            className="hover:bg-surface-muted block w-full rounded-md px-3 py-2 text-left text-sm disabled:opacity-60"
          >
            {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
