import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * Layout primitives for public pages. Pages are composed from full-width bands: white, light
 * gray, charcoal and the red field (mastheads and the closing call to action). Boxes are used
 * only where a box is the right structure for the information.
 */

type Tone = "plain" | "fog" | "warm" | "ink" | "red";

const BAND: Record<Tone, string> = {
  plain: "bg-bg text-fg",
  fog: "bg-band text-fg",
  warm: "bg-band-warm text-fg",
  ink: "bg-fg text-bg",
  red: "field-hero",
};

/** A full-width section band with the page container inside it. */
export function Band({
  tone = "plain",
  className,
  innerClassName,
  children,
  id,
  labelledBy,
  flush = false,
}: Readonly<{
  tone?: Tone;
  className?: string;
  innerClassName?: string;
  children: ReactNode;
  id?: string;
  labelledBy?: string;
  /** Skip the vertical padding (for bands that manage their own). */
  flush?: boolean;
}>) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn(BAND[tone], className)}>
      <div className={cn("page-x", !flush && "section-y", innerClassName)}>{children}</div>
    </section>
  );
}

export function Eyebrow({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return <p className={cn("t-eyebrow text-primary", className)}>{children}</p>;
}

/** Breadcrumb trail. The last item is the current page and is not a link. */
export function Breadcrumbs({ items }: Readonly<{ items: { href?: string; label: string }[] }>) {
  return (
    <nav aria-label="Breadcrumb" className="t-meta">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center gap-2">
            {i > 0 ? <span aria-hidden>/</span> : null}
            {it.href ? (
              <Link href={it.href} className="underline-offset-4 hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-bold">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const MASTHEAD: Record<"red" | "slate" | "sand", { band: string; eyebrow: string; lead: string }> =
  {
    red: { band: "field-hero masthead", eyebrow: "text-field-accent", lead: "text-white/95" },
    slate: { band: "field-slate", eyebrow: "text-slate-accent", lead: "text-white/90" },
    sand: { band: "field-sand", eyebrow: "text-primary", lead: "text-fg" },
  };

/**
 * The opening of a research page: a colored band (as portals open each section with its own
 * color), carrying breadcrumbs, eyebrow, title, a lead paragraph and optional actions. Red opens
 * the guides about law and applying, slate the directory pages, and sand the preparation pages.
 */
export function PageMasthead({
  eyebrow,
  title,
  lead,
  breadcrumbs,
  actions,
  aside,
  tone = "red",
}: Readonly<{
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  breadcrumbs?: { href?: string; label: string }[];
  actions?: ReactNode;
  aside?: ReactNode;
  tone?: "red" | "slate" | "sand";
}>) {
  const t = MASTHEAD[tone];
  return (
    <header className={t.band}>
      <div className="page-x pt-7 pb-10 sm:pt-9 sm:pb-14">
        {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        <div
          className={cn(
            "grid gap-8",
            !!breadcrumbs && "mt-6",
            !!aside && "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end",
          )}
        >
          <div className="min-w-0">
            {eyebrow ? <p className={cn("t-eyebrow", t.eyebrow)}>{eyebrow}</p> : null}
            <h1 className={cn("t-h1", !!eyebrow && "mt-3")}>{title}</h1>
            {lead ? (
              <p className={cn("mt-4 max-w-3xl text-[1.0625rem] leading-relaxed", t.lead)}>
                {lead}
              </p>
            ) : null}
            {actions ? <div className="mt-7 flex flex-wrap gap-3">{actions}</div> : null}
          </div>
          {aside ? <div className="min-w-0">{aside}</div> : null}
        </div>
      </div>
    </header>
  );
}

/** Section heading block: optional eyebrow, bold heading, supporting line. */
export function SectionIntro({
  eyebrow,
  title,
  children,
  id,
  action,
  className,
}: Readonly<{
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  id?: string;
  action?: ReactNode;
  className?: string;
}>) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-4", className)}>
      <div className="max-w-3xl min-w-0">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h2 id={id} className={cn("t-h2", !!eyebrow && "mt-3")}>
          {title}
        </h2>
        {children ? <div className="text-fg-muted mt-4 text-lg">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** A text link with an arrow, used for "read on" actions in editorial sections. */
export function ArrowLink({
  href,
  children,
  className,
  invert = false,
}: Readonly<{
  href: string;
  children: ReactNode;
  className?: string;
  invert?: boolean;
}>) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-1.5 text-[0.9375rem] font-bold underline-offset-4 hover:underline",
        invert ? "text-white" : "text-primary hover:text-primary-strong",
        className,
      )}
    >
      {children}
      <ArrowRight
        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

/** Two columns: a heading column and a body column, separated by space rather than a box. */
export function SplitFeature({
  heading,
  children,
  reverse = false,
  className,
}: Readonly<{
  heading: ReactNode;
  children: ReactNode;
  reverse?: boolean;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
        reverse && "lg:[&>*:first-child]:order-2",
        className,
      )}
    >
      <div className="min-w-0">{heading}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Closing call to action: the red field, one sentence and one or two actions. */
export function CTASection({
  title,
  children,
  actions,
}: Readonly<{
  title: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
}>) {
  return (
    <section className="field-hero">
      <div className="page-x grid gap-8 py-14 sm:py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
        <div>
          <h2 className="t-h1">{title}</h2>
          {children ? <p className="t-lead mt-4 max-w-2xl text-white/95">{children}</p> : null}
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">{actions}</div>
      </div>
    </section>
  );
}

/** Long-form text column with comfortable measure and spacing between elements. */
export function Prose({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div
      className={cn(
        "[&_h2]:t-h2 [&_h3]:t-h3 max-w-[44rem] space-y-5 text-[1.0625rem] leading-[1.7] [&_h2]:mt-12 [&_h2]:mb-1 [&_h3]:mt-8 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
