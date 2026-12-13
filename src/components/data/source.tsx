import { ExternalLink, FileText } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type SourceRef = {
  organization: string;
  title: string;
  url: string;
  effectiveYear?: number | null;
  effectiveCycle?: string | null;
  retrievedAt: string | Date;
  verifiedAt?: string | Date | null;
  verificationStatus?: string | null;
};

function fmt(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/** Only http(s) links are rendered as links; anything else is shown as plain text. */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function verificationLabel(status: string | null | undefined): {
  text: string;
  tone: string;
} {
  switch (status) {
    case "verified":
      return { text: "Verified", tone: "text-success" };
    case "pending_review":
      return { text: "Awaiting review", tone: "text-warning" };
    case "parse_failed":
      return { text: "Parsing failed", tone: "text-danger" };
    case "unverified":
      return { text: "Not yet verified", tone: "text-warning" };
    default:
      return { text: "Unknown", tone: "text-fg-muted" };
  }
}

/**
 * The verification line for a citation, or null when the citation carries no verification
 * status (a document reference such as the ABA Council list behind school identity). Showing
 * "Unknown" there would read as doubt about an official source; the retrieval date is shown
 * instead.
 */
export function citationStatus(
  source: Pick<SourceRef, "verificationStatus" | "verifiedAt">,
): { text: string; tone: string } | null {
  const status = source.verificationStatus ?? (source.verifiedAt ? "verified" : null);
  return status ? verificationLabel(status) : null;
}

/**
 * Reusable provenance disclosure. Renders a compact "Source" control; expanding it shows the
 * organization, document, effective year/cycle, retrieval and verification dates and a link.
 * Built on <details> so it works without JavaScript and is keyboard accessible.
 */
export function SourceCitation({
  source,
  label = "Source",
  className,
  align = "left",
}: Readonly<{
  source: SourceRef | null | undefined;
  label?: string;
  className?: string;
  align?: "left" | "right";
}>) {
  if (!source) return null;
  const href = safeExternalUrl(source.url);
  const v = citationStatus(source);
  return (
    <details className={cn("group relative inline-block text-left", className)}>
      <summary className="text-fg-muted hover:text-fg inline-flex min-h-6 cursor-pointer list-none items-center gap-1 rounded px-1 text-xs font-medium underline decoration-dotted underline-offset-4 [&::-webkit-details-marker]:hidden">
        <FileText className="h-3.5 w-3.5" aria-hidden />
        {/* An empty label shows the icon alone, which still needs a name. */}
        {label || <span className="sr-only">Source</span>}
      </summary>
      <div
        className={cn(
          "border-border bg-surface shadow-card absolute z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-lg border p-4 text-xs",
          align === "right" ? "right-0" : "left-0",
        )}
      >
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-fg-muted">Organization</dt>
          <dd className="text-fg font-medium">{source.organization}</dd>
          <dt className="text-fg-muted">Document</dt>
          <dd className="text-fg">{source.title}</dd>
          {source.effectiveYear || source.effectiveCycle ? (
            <>
              <dt className="text-fg-muted">Covers</dt>
              <dd className="text-fg">
                {source.effectiveCycle
                  ? `${source.effectiveCycle} cycle`
                  : `Report year ${source.effectiveYear}`}
              </dd>
            </>
          ) : null}
          <dt className="text-fg-muted">Retrieved</dt>
          <dd className="text-fg">{fmt(source.retrievedAt)}</dd>
          {v ? (
            <>
              <dt className="text-fg-muted">Status</dt>
              <dd className={cn("font-medium", v.tone)}>
                {v.text}
                {source.verifiedAt ? ` · ${fmt(source.verifiedAt)}` : ""}
              </dd>
            </>
          ) : null}
        </dl>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary mt-3 inline-flex items-center gap-1 font-medium hover:underline"
          >
            Open official source <ExternalLink className="h-3 w-3" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
    </details>
  );
}

/** Explanatory tooltip for defined terms (e.g. ABA employment categories). */
export function InfoTip({ children, label }: Readonly<{ children: ReactNode; label: string }>) {
  return (
    <details className="group relative inline-block align-middle">
      <summary
        className="border-border-strong text-fg-muted hover:text-fg inline-flex h-4 w-4 cursor-pointer list-none items-center justify-center rounded-full border text-[10px] font-semibold [&::-webkit-details-marker]:hidden"
        aria-label={`What is ${label}?`}
      >
        ?
      </summary>
      <div className="border-border bg-surface text-fg shadow-card absolute left-0 z-30 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-lg border p-3 text-xs leading-relaxed font-normal">
        {children}
      </div>
    </details>
  );
}
