import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { buttonClass } from "@/components/ui/button";
import type { Tone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

/** Badge tone for each issue-report status (text carries the meaning; tone only supports it). */
export const ISSUE_STATUS_TONE: Record<string, Tone> = {
  new: "warning",
  under_review: "info",
  resolved: "success",
  duplicate: "neutral",
  rejected: "neutral",
};

/** The opening of an admin page: section eyebrow, title, one-line purpose, optional actions. */
export function AdminHeader({
  section = "Data administration",
  title,
  description,
  actions,
  back,
}: Readonly<{
  section?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** A link back to the list a detail page belongs to. */
  back?: { href: string; label: string };
}>) {
  return (
    <div className="mb-7">
      {back ? (
        <Link
          href={back.href}
          className="text-fg-muted hover:text-primary mb-3 inline-flex items-center gap-1.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <WorkspaceHeader
        section={section}
        title={title}
        description={description}
        actions={actions}
      />
    </div>
  );
}

/**
 * A GET filter form in one gray bar: labelled controls side by side, then the Filter button.
 * The filters themselves are unchanged; this only gives them one shape across the console.
 */
export function FilterBar({
  children,
  action,
  submitLabel = "Filter",
  className,
  reset,
}: Readonly<{
  children: ReactNode;
  action?: string;
  submitLabel?: string;
  className?: string;
  /** Where "Clear" leads (the unfiltered page). */
  reset?: string;
}>) {
  return (
    <form
      method="get"
      action={action}
      role="search"
      className={cn(
        "bg-surface-muted border-border flex flex-wrap items-end gap-3 rounded-lg border px-4 py-3 text-sm",
        className,
      )}
    >
      {children}
      <div className="flex items-center gap-3">
        <button type="submit" className={buttonClass("secondary", "md", "h-11")}>
          {submitLabel}
        </button>
        {reset ? (
          <Link href={reset} className="text-fg-muted hover:text-primary text-sm font-semibold">
            Clear
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** One labelled control inside a FilterBar. */
export function FilterField({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <label className="text-fg flex flex-col gap-1 text-[0.8125rem] font-semibold">
      {label}
      {children}
    </label>
  );
}

/** A plain count line under a filter bar ("197 pending changes"). */
export function ResultCount({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="text-fg-muted text-sm">{children}</p>;
}

/** Newer/older pagination links. */
export function Pager({
  prev,
  next,
  prevLabel = "Newer",
  nextLabel = "Older",
}: Readonly<{
  prev?: string | null;
  next?: string | null;
  prevLabel?: string;
  nextLabel?: string;
}>) {
  if (!prev && !next) return null;
  return (
    <nav aria-label="Pagination" className="flex justify-between gap-3 pt-2 text-sm">
      {prev ? (
        <Link className={buttonClass("secondary", "sm")} href={prev}>
          ← {prevLabel}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link className={buttonClass("secondary", "sm")} href={next}>
          {nextLabel} →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** CSV and JSON download links for an admin export (`/api/admin/export/{dataset}`). */
export function ExportLinks({
  dataset,
  status,
  label = "Export",
}: Readonly<{ dataset: "issues" | "audit" | "changes"; status?: string; label?: string }>) {
  const qs = status ? `&status=${encodeURIComponent(status)}` : "";
  const base = `/api/admin/export/${dataset}?format=`;
  return (
    <span className="text-sm">
      {label}:{" "}
      <a className="link" href={`${base}csv${qs}`}>
        CSV
      </a>{" "}
      ·{" "}
      <a className="link" href={`${base}json${qs}`}>
        JSON
      </a>
    </span>
  );
}
