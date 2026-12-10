import Link from "next/link";
import { cn } from "@/lib/cn";

const ROWS = [
  {
    term: "Area of law",
    what: "What the legal work is about.",
    example: "Immigration law, tax law, intellectual property",
    href: "/areas-of-law",
    link: "Areas of law",
  },
  {
    term: "Legal career",
    what: "The role or job title someone holds. Some need a J.D. and a law license; many do not.",
    example: "Public defender, patent agent, compliance analyst",
    href: "/careers",
    link: "Legal careers",
  },
  {
    term: "Career setting",
    what: "Where someone works.",
    example: "Large firm, government, in-house legal department",
    href: null,
    link: null,
  },
  {
    term: "Industry",
    what: "The part of the economy the employer belongs to.",
    example: "Health care, technology, energy",
    href: null,
    link: null,
  },
] as const;

/**
 * Explains four ideas that are easy to blur: an area of law, a career (role), a career
 * setting and an industry. A tax attorney (career) practises tax law (area) at a large firm
 * (setting) for clients in energy (industry).
 */
export function ConceptExplainer({ className }: Readonly<{ className?: string }>) {
  return (
    <section
      aria-labelledby="concepts-h"
      className={cn("border-border bg-band-warm rounded-lg border px-5 py-5 sm:px-6", className)}
    >
      <h2 id="concepts-h" className="t-h3">
        Four different things
      </h2>
      <p className="text-fg-muted mt-2 text-[0.9375rem]">
        A tax attorney (a career) practises tax law (an area of law) at a large firm (a setting) for
        clients in energy (an industry). This guide keeps them apart.
      </p>
      <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {ROWS.map((r) => (
          <div key={r.term} className="border-border border-t pt-3">
            <dt className="font-semibold">
              {r.href ? (
                <Link href={r.href} className="link">
                  {r.term}
                </Link>
              ) : (
                r.term
              )}
            </dt>
            <dd className="text-fg-muted mt-1 text-sm">{r.what}</dd>
            <dd className="t-meta mt-1">For example: {r.example}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
