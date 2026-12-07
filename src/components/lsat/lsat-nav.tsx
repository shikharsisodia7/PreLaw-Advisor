"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/lsat", label: "Overview" },
  { href: "/lsat/scores", label: "Scores" },
  { href: "/lsat/analytics", label: "Analytics" },
  { href: "/lsat/target", label: "Target" },
  { href: "/lsat/study", label: "Study plan" },
  { href: "/lsat/journal", label: "Journal" },
  { href: "/lsat/schools", label: "Schools" },
  { href: "/lsat/report", label: "Report" },
];

/** Section navigation inside the LSAT Center. */
export function LsatNav() {
  const path = usePathname() ?? "/lsat";
  const active = (href: string) =>
    href === "/lsat" ? path === "/lsat" : path === href || path.startsWith(`${href}/`);
  return (
    <nav
      aria-label="LSAT Center"
      className="border-border -mx-1 overflow-x-auto border-b print:hidden"
    >
      <ul className="flex min-w-max gap-1 px-1">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={cn(
                "-mb-px inline-block border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap",
                active(l.href)
                  ? "border-primary text-fg"
                  : "text-fg-muted hover:text-fg hover:border-border-strong border-transparent",
              )}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
