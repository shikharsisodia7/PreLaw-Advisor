"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  BookOpenText,
  CalendarDays,
  FileText,
  FolderLock,
  LayoutDashboard,
  MessagesSquare,
  PiggyBank,
  Settings,
  UserRound,
  Users,
} from "lucide-react";

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/saved", label: "Saved schools", icon: Bookmark },
  { href: "/applications", label: "Applications", icon: FileText },
  { href: "/essays", label: "Essays", icon: BookOpenText },
  { href: "/recommenders", label: "Recommenders", icon: Users },
  { href: "/deadlines", label: "Deadlines", icon: CalendarDays },
  { href: "/documents", label: "Documents", icon: FolderLock },
  { href: "/costs", label: "Costs & offers", icon: PiggyBank },
  { href: "/advisor", label: "Advisor", icon: MessagesSquare },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function WorkspaceNav() {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav aria-label="Workspace" className="min-w-0 lg:sticky lg:top-28 lg:self-start">
      <p className="t-eyebrow text-fg border-rule mb-2 hidden border-b pb-2 lg:block">
        My workspace
      </p>
      <ul className="border-border relative -mx-5 flex gap-4 overflow-x-auto border-b px-5 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:border-b-0 lg:px-0">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className="text-fg-muted hover:text-fg aria-[current=page]:border-primary aria-[current=page]:text-fg flex items-center gap-2.5 border-b-2 border-transparent px-1 py-2 text-[0.9375rem] font-medium whitespace-nowrap lg:border-b-0 lg:border-l-2 lg:px-3 lg:py-1.5"
            >
              <Icon className="h-4 w-4 lg:hidden" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
