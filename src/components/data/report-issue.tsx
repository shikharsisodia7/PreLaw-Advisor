import Link from "next/link";
import { Flag } from "lucide-react";
import { cn } from "@/lib/cn";

/** Link to the public report form, prefilled with what the reader was looking at. */
export function reportIssueHref(opts: {
  school?: string;
  section?: string;
  field?: string;
  page?: string;
  category?: string;
}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(opts)) if (v) p.set(k, v.slice(0, k === "page" ? 500 : 120));
  const qs = p.toString();
  return qs ? `/report?${qs}` : "/report";
}

export function ReportIssueLink({
  school,
  section,
  field,
  page,
  category,
  label = "Report an issue",
  srContext,
  className,
}: Readonly<{
  school?: string;
  section?: string;
  field?: string;
  page?: string;
  category?: string;
  label?: string;
  /** Extra words for screen readers when several links share a page ("with Tax Clinic"). */
  srContext?: string;
  className?: string;
}>) {
  return (
    <Link
      href={reportIssueHref({ school, section, field, page, category })}
      className={cn(
        "text-fg-muted hover:text-fg inline-flex items-center gap-1 text-xs font-semibold underline-offset-4 hover:underline",
        className,
      )}
    >
      <Flag className="h-3 w-3" aria-hidden />
      {label}
      {srContext ? <span className="sr-only"> {srContext}</span> : null}
    </Link>
  );
}
