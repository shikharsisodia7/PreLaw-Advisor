import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { SourceCitation, type SourceRef } from "@/components/data/source";
import { Missing } from "@/components/data/value";
import { Breadcrumbs } from "@/components/editorial/layout";

/**
 * The institutional header of a school profile: the red band with the school's name, place,
 * status and official site on the left and the student's actions on the right. The key-facts
 * panel overlaps the band's lower edge.
 */
export function ProfileBand({
  name,
  location,
  facts,
  website,
  actions,
}: Readonly<{
  name: string;
  location: string;
  facts: { label: string; value: ReactNode }[];
  website: string | null;
  actions: ReactNode;
}>) {
  return (
    <header className="field-hero masthead">
      <div className="page-x pt-6 pb-20 sm:pt-7 sm:pb-24">
        <Breadcrumbs
          items={[
            { href: "/", label: "Home" },
            { href: "/schools", label: "Law schools" },
            { label: name },
          ]}
        />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div className="min-w-0">
            <h1 className="t-h1">{name}</h1>
            <p className="mt-2 text-[1.0625rem] font-semibold text-white/95">{location}</p>
            <dl className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[0.9375rem]">
              {facts.map((f) => (
                <div key={f.label} className="flex items-center">
                  <dt className="sr-only">{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
              {website ? (
                <div className="flex items-center">
                  <dt className="sr-only">Website</dt>
                  <dd>
                    <a
                      href={website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold underline underline-offset-4 hover:decoration-2"
                    >
                      Official website
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end">{actions}</div>
        </div>
      </div>
    </header>
  );
}

export type KeyFactItem = {
  label: string;
  value: ReactNode | null;
  /** The year or class the figure describes. */
  note?: string;
  /** A second line, e.g. the 25th–75th percentile range. */
  detail?: string;
  source?: SourceRef | null;
};

/**
 * The key-facts panel: the headline published figures, each with the year it describes, its
 * source and "Not reported" when the school has no verified value.
 */
export function KeyFacts({
  items,
  footnote,
}: Readonly<{ items: KeyFactItem[]; footnote: ReactNode }>) {
  return (
    <section aria-label="Key facts" className="page-x relative -mt-14 sm:-mt-16">
      <dl className="border-border bg-surface shadow-card grid grid-cols-2 rounded-lg border sm:grid-cols-3 lg:grid-cols-6">
        {items.map((it, i) => (
          <div
            key={it.label}
            className={cn(
              "border-border flex min-w-0 flex-col px-4 py-4 sm:px-5 sm:py-5",
              ruleClasses(i),
            )}
          >
            <dt className="t-label text-fg-muted">{it.label}</dt>
            <dd className="t-data mt-2 text-[1.625rem] whitespace-nowrap sm:text-[2rem]">
              {it.value ?? <Missing className="text-base" />}
            </dd>
            {it.detail ? <dd className="t-meta num mt-1">{it.detail}</dd> : null}
            {it.note ? <dd className="t-meta mt-1">{it.note}</dd> : null}
            {it.source ? (
              <dd className="mt-auto pt-2">
                <SourceCitation
                  source={it.source}
                  className="-ml-1"
                  align={i % 2 === 1 || i >= 4 ? "right" : "left"}
                />
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
      <p className="t-meta mt-3 max-w-4xl">{footnote}</p>
    </section>
  );
}

/**
 * Rules between key-fact cells: two columns on phones, three on tablets, one row on desktop.
 * Each breakpoint adds only the class that changes, so no two classes compete.
 */
function ruleClasses(i: number) {
  // Literal class names, so Tailwind finds them: [left on, left off, top on, top off].
  const at = [
    { l: i % 2 === 1, t: i >= 2, c: ["border-l", "border-l-0", "border-t", "border-t-0"] },
    {
      l: i % 3 !== 0,
      t: i >= 3,
      c: ["sm:border-l", "sm:border-l-0", "sm:border-t", "sm:border-t-0"],
    },
    { l: i > 0, t: false, c: ["lg:border-l", "lg:border-l-0", "lg:border-t", "lg:border-t-0"] },
  ];
  const out: string[] = [];
  let prev = { l: false, t: false };
  for (const a of at) {
    if (a.l !== prev.l) out.push(a.l ? a.c[0]! : a.c[1]!);
    if (a.t !== prev.t) out.push(a.t ? a.c[2]! : a.c[3]!);
    prev = a;
  }
  return out.join(" ");
}

/** The profile's section tabs, sticky under the site header. Links, so each tab has a URL. */
export function ProfileTabs({
  tabs,
  current,
  href,
}: Readonly<{
  tabs: readonly { key: string; label: string }[];
  current: string;
  href: (key: string) => string;
}>) {
  return (
    <nav
      aria-label="School sections"
      className="bg-surface border-border sticky top-[4.25rem] z-30 mt-8 border-y lg:top-[6.75rem]"
    >
      <div className="page-x portal-tabs overflow-x-auto">
        <ul className="-ml-3 flex min-w-max gap-x-1">
          {tabs.map((t) => (
            <li key={t.key}>
              <Link
                href={href(t.key)}
                aria-current={current === t.key ? "page" : undefined}
                className="text-fg-muted hover:text-fg aria-[current=page]:text-fg inline-block px-3 py-3.5 text-[0.9375rem] font-semibold aria-[current=page]:font-bold aria-[current=page]:shadow-[inset_0_-3px_0_var(--primary)]"
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
