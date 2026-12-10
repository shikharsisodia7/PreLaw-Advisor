import type { ReactNode } from "react";
import { WorkspaceHeader } from "@/components/workspace/page-header";

/** The opening of an Advisor Portal page that sits in the white content panel. */
export function PortalHeader({
  title,
  description,
  actions,
}: Readonly<{
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}>) {
  return (
    <WorkspaceHeader
      section="Advisor Portal"
      title={title}
      description={description}
      actions={actions}
    />
  );
}

/**
 * The opening of a portal page that lays out its own panels on the gray field (the overview and
 * a student's record): a white header panel with a red top edge, as on the student dashboard.
 */
export function PortalHeaderCard({
  eyebrow = "Advisor Portal",
  title,
  children,
  aside,
}: Readonly<{
  eyebrow?: string;
  title: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}>) {
  return (
    <header
      className={
        aside
          ? "bg-surface border-border border-t-primary grid grid-cols-[minmax(0,1fr)] gap-6 rounded-lg border border-t-4 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center"
          : "bg-surface border-border border-t-primary rounded-lg border border-t-4 px-5 py-6 sm:px-7"
      }
    >
      <div className="min-w-0">
        <p className="t-eyebrow text-primary">{eyebrow}</p>
        <h1 className="t-h2 mt-2 break-words">{title}</h1>
        {children ? (
          <div className="text-fg-muted mt-2 max-w-3xl text-[0.9375rem]">{children}</div>
        ) : null}
      </div>
      {aside ? <div className="bg-band min-w-0 rounded-lg px-5 py-4">{aside}</div> : null}
    </header>
  );
}
