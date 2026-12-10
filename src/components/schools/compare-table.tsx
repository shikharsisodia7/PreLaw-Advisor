import Link from "next/link";
import type { ReactNode } from "react";
import { X } from "lucide-react";

export type CompareColumn = {
  id: string;
  name: string;
  href: string;
  place: string;
  /** The comparison without this school. */
  removeHref: string;
};

export type CompareSection = {
  key: string;
  label: string;
  lines: { label: string; note?: string; cells: ReactNode[] }[];
};

/**
 * The side-by-side comparison: one row per measure, one column per school, in the order the
 * student chose. The measure column stays put while the table scrolls sideways on narrow
 * screens; on wide screens the school names stay in view under the site header as the page
 * scrolls. It describes each school and never orders, scores or highlights one.
 */
export function CompareTable({
  columns,
  sections,
}: Readonly<{
  columns: CompareColumn[];
  sections: CompareSection[];
}>) {
  const stickyCol =
    "bg-surface sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--border)] lg:shadow-none";
  return (
    <div className="border-border bg-surface relative mt-6 overflow-x-auto rounded-lg border lg:overflow-visible">
      <table
        className="w-full table-fixed border-separate border-spacing-0 text-[0.9375rem]"
        // Each school keeps a readable column; narrow screens scroll the wrapper sideways.
        style={{ minWidth: `${8 + columns.length * 10.5}rem` }}
      >
        <caption className="sr-only">
          Side-by-side comparison of {columns.length} {columns.length === 1 ? "school" : "schools"}
        </caption>
        <colgroup>
          <col className="w-32 sm:w-56" />
          {columns.map((c) => (
            <col key={c.id} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              className="t-eyebrow text-fg-muted bg-surface-muted border-border sticky left-0 z-30 rounded-tl-lg border-b px-3 py-4 text-left align-bottom sm:px-4 lg:top-[6.75rem]"
            >
              Measure
            </th>
            {columns.map((c, i) => (
              <th
                key={c.id}
                scope="col"
                className={`bg-surface-muted border-border border-b border-l px-4 py-4 text-left align-top lg:sticky lg:top-[6.75rem] lg:z-20 ${i === columns.length - 1 ? "rounded-tr-lg" : ""}`}
              >
                <Link
                  href={c.href}
                  className="text-fg hover:text-primary block text-[1.0625rem] leading-snug font-bold underline-offset-4 hover:underline"
                >
                  {c.name}
                </Link>
                {c.place ? <span className="t-meta mt-1 block font-normal">{c.place}</span> : null}
                <Link
                  href={c.removeHref}
                  className="text-fg-muted hover:text-primary mt-2 inline-flex items-center gap-1 text-[0.8125rem] font-semibold"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Remove<span className="sr-only"> {c.name} from the comparison</span>
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        {sections.map((sec) => (
          <tbody key={sec.key}>
            <tr>
              <th
                scope="colgroup"
                colSpan={columns.length + 1}
                className="bg-band border-border border-b px-0 py-0 text-left"
              >
                <span className="sticky left-0 inline-block px-4 pt-5 pb-2.5 text-[1.0625rem] font-bold">
                  {sec.label}
                </span>
              </th>
            </tr>
            {sec.lines.map((line) => (
              <tr key={line.label}>
                <th
                  scope="row"
                  className={`${stickyCol} border-border text-fg-muted border-b px-3 py-3 text-left align-top text-sm font-semibold sm:px-4`}
                >
                  {line.label}
                  {line.note ? (
                    <span className="mt-1 block text-xs font-normal">{line.note}</span>
                  ) : null}
                </th>
                {line.cells.map((cell, i) => (
                  <td
                    key={columns[i]!.id}
                    className="num border-border border-b border-l px-4 py-3 align-top"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
