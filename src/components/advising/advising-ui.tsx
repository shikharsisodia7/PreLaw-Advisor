import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { scopeLabel } from "@/lib/advising/scopes";
import { cellText, SUPPRESSED_LABEL } from "@/lib/advising/suppression";
import type { ReportSection } from "@/lib/advising/report";

export function StatusBadge({
  map,
  value,
}: Readonly<{
  map: Record<string, { label: string; tone: Tone }>;
  value: string;
}>) {
  const s = map[value];
  return <Badge tone={s?.tone ?? "neutral"}>{s?.label ?? value}</Badge>;
}

/** What a student shares with an advisor, as text chips. "Nothing shared" when empty. */
export function ScopeChips({
  scopes,
  empty = "Nothing shared",
}: Readonly<{
  scopes: string[];
  empty?: string;
}>) {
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

/** Placeholder for a section the student has not granted. Says so in words, with a lock. */
export function NotShared({ what }: Readonly<{ what: string }>) {
  return (
    <div className="border-border-strong/60 bg-surface-muted text-fg-muted flex items-start gap-3 rounded-md border border-dashed px-4 py-3 text-sm">
      <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        <strong className="text-fg font-semibold">Not shared by the student.</strong> You will see{" "}
        {what.charAt(0).toLowerCase() + what.slice(1)} here only if they choose to share it with
        you.
      </p>
    </div>
  );
}

export function DefinitionList({ rows }: Readonly<{ rows: Array<[ReactNode, ReactNode]> }>) {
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
}: Readonly<{
  sections: ReportSection[];
  idPrefix: string;
}>) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-8 gap-y-6 xl:grid-cols-2">
      {sections.map((s) => (
        <DataTable key={s.metric} caption={s.title}>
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
