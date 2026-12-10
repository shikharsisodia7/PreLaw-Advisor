import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Badge, type Tone } from "@/components/ui/badge";

/*
 * Where a number or statement comes from. Every finance figure, and every advisor answer, says
 * which of these it is, in words (never color alone):
 *   published  — a figure a school or agency published (ABA Standard 509, studentaid.gov, NCBE)
 *   assumption — a number the student typed or chose (an offer, a rate, an increase)
 *   estimate   — arithmetic PreLaw Advisor did on the two above; never a guarantee
 *   model      — text an AI model wrote from the records it was given
 */
export type Provenance = "published" | "assumption" | "estimate" | "model";

export const PROVENANCE: Record<Provenance, { label: string; tone: Tone; meaning: string }> = {
  published: {
    label: "Published figure",
    tone: "success",
    meaning: "Reported by the school or agency, with its year and source.",
  },
  assumption: {
    label: "Your assumption",
    tone: "primary",
    meaning: "A number you entered or chose. Change it any time.",
  },
  estimate: {
    label: "Calculated estimate",
    tone: "info",
    meaning: "Arithmetic on the figures above. Not a guaranteed cost or offer.",
  },
  model: {
    label: "Model-generated",
    tone: "warning",
    meaning: "Written by an AI model from the cited records. Check it against them.",
  },
};

/** A small labeled badge; pass children to override the wording. */
export function ProvenanceBadge({
  kind,
  children,
  className,
}: Readonly<{
  kind: Provenance;
  children?: ReactNode;
  className?: string;
}>) {
  const p = PROVENANCE[kind];
  return (
    <Badge tone={p.tone} className={cn("px-2 py-0 text-[0.6875rem]", className)}>
      {children ?? p.label}
    </Badge>
  );
}

/** The key that explains the badges, shown once near the top of a page. */
export function ProvenanceLegend({
  kinds = ["published", "assumption", "estimate"],
  className,
  title = "How figures are labeled",
}: Readonly<{
  kinds?: Provenance[];
  className?: string;
  title?: string;
}>) {
  return (
    <div
      className={cn(
        "border-border bg-surface-muted rounded-lg border px-4 py-3 text-sm sm:px-5",
        className,
      )}
    >
      <p className="font-semibold">{title}</p>
      <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        {kinds.map((k) => (
          <div key={k} className="min-w-0">
            <dt>
              <ProvenanceBadge kind={k} />
            </dt>
            <dd className="t-meta mt-1">{PROVENANCE[k].meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
