import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Questions and answers as native disclosure widgets: they open with a click, Enter or Space,
 * need no JavaScript, and every answer is in the page for search and for print.
 */
export function Faq({ items }: Readonly<{ items: { q: string; a: ReactNode }[] }>) {
  return (
    <div className="border-fg border-t-2">
      {items.map((it) => (
        <details key={it.q} className="faq-item border-border group border-b">
          <summary className="hover:text-primary flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.125rem] font-bold [&::-webkit-details-marker]:hidden">
            {it.q}
            <ChevronDown
              className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden
            />
          </summary>
          <div className="text-fg-muted max-w-3xl pb-6 text-[1.0313rem] leading-relaxed">
            {it.a}
          </div>
        </details>
      ))}
    </div>
  );
}
