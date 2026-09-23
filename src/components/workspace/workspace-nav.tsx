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
    <nav aria-label="Workspace" className="lg:sticky lg:top-20 lg:self-start">
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className="text-fg-muted hover:bg-surface-muted hover:text-fg aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-strong flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap"
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
