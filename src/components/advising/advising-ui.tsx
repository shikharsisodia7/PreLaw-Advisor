import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { scopeLabel } from "@/lib/advising/scopes";
import { cellText, SUPPRESSED_LABEL } from "@/lib/advising/suppression";
import type { ReportSection } from "@/lib/advising/report";

/** In-section navigation for the student Advisor Center and the Advisor Portal. */
export function SubNav({
  label,
  items,
  current,
}: {
  label: string;
  items: ReadonlyArray<readonly [href: string, text: string]>;
  current: string;
}) {
  return (
    <nav
      aria-label={label}
      // The workspace sidebar already lists the student pages on wide screens.
      className={cn("border-border mt-5 border-b", items === STUDENT_NAV && "lg:hidden")}
    >
      <ul className="-mb-px flex flex-wrap gap-x-1">
        {items.map(([href, text]) => {
          const active = current === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-block border-b-2 px-3 py-2 text-sm font-semibold",
                  active
                    ? "border-primary text-primary"
                    : "text-fg-muted hover:text-fg border-transparent",
                )}
              >
                {text}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export const STUDENT_NAV = [
  ["/advising", "My advisors"],
  ["/advising/sharing", "Sharing"],
  ["/advising/appointments", "Appointments"],
  ["/advising/events", "Events"],
  ["/advising/resources", "Resources"],
] as const;

export const PORTAL_NAV = [
  ["/advisor-portal", "Dashboard"],
  ["/advisor-portal/invitations", "Invitations"],
  ["/advisor-portal/appointments", "Appointments"],
  ["/advisor-portal/events", "Events"],
  ["/advisor-portal/resources", "Resources"],
  ["/advisor-portal/reports", "Reports"],
  ["/advisor-portal/profile", "Profile"],
] as const;

export function StatusBadge({
  map,
  value,
}: {
  map: Record<string, { label: string; tone: Tone }>;
  value: string;
}) {
  const s = map[value];
  return <Badge tone={s?.tone ?? "neutral"}>{s?.label ?? value}</Badge>;
}

/** What a student shares with an advisor, as text chips. "Nothing shared" when empty. */
export function ScopeChips({
  scopes,
  empty = "Nothing shared",
}: {
  scopes: string[];
  empty?: string;
}) {
  if (!scopes.length) return <span className="text-fg-muted text-sm">{empty}</span>;
  const counts = new Map<string, number>();
  for (const s of scopes) counts.set(s, (counts.get(s) ?? 0) + 1);
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Shared">
      {[...counts.entries()].map(([s, n]) => (
        <li key={s}>
          <Badge tone="info">
            {scopeLabel(s)}
            {s === "essay" || s === "document" ? ` × ${n}` : ""}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** Placeholder for a section the student has not granted. */
export function NotShared({ what }: { what: string }) {
  return (
    <p className="border-border bg-band-warm text-fg-muted rounded-md border px-4 py-3 text-sm">
      Not shared by the student. {what} appears here only if the student chooses to share it.
    </p>
  );
}

export function DefinitionList({ rows }: { rows: Array<[ReactNode, ReactNode]> }) {
  return (
    <dl className="divide-border border-border divide-y border-y text-sm">
      {rows.map(([k, v], i) => (
        <div key={i} className="grid gap-1 py-2 sm:grid-cols-[14rem_1fr] sm:gap-4">
          <dt className="text-fg-muted font-medium">{k}</dt>
          <dd className="min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Aggregate report tables. Every hidden cell says why, in words. */
export function ReportTables({
  sections,
  idPrefix,
}: {
  sections: ReportSection[];
  idPrefix: string;
}) {
  return (
    <div className="space-y-8">
      {sections.map((s) => (
        <DataTable key={s.metric} caption={s.title} className="max-w-3xl">
          <thead>
            <tr>
              <Th>Category</Th>
              <Th className="text-right">Students</Th>
            </tr>
          </thead>
          <tbody>
            {s.cells.map((c) => (
              <tr key={`${idPrefix}-${s.metric}-${c.bucket}`}>
                <Td>{c.label}</Td>
                {c.hidden ? (
                  <Td className="text-fg-muted text-right text-xs">{SUPPRESSED_LABEL}</Td>
                ) : (
                  <TdNum>{cellText(c)}</TdNum>
                )}
              </tr>
            ))}
          </tbody>
        </DataTable>
      ))}
    </div>
  );
}
