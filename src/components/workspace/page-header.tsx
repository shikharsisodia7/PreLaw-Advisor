import type { ReactNode } from "react";

/**
 * The opening of a signed-in workspace page: title, optional kind of record, one-line purpose and
 * optional actions. Every workspace page uses it so the hierarchy is the same everywhere.
 */
export function WorkspaceHeader({
  title,
  meta,
  description,
  actions,
}: Readonly<{
  title: ReactNode;
  /** A plain line under the title naming what kind of record this is. */
  meta?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}>) {
  return (
    <header className="border-border flex flex-wrap items-end justify-between gap-4 border-b pb-5">
      <div className="min-w-0">
        <h1 className="t-h2">{title}</h1>
        {meta ? <p className="text-fg-muted mt-1 text-[0.9375rem] font-semibold">{meta}</p> : null}
        {description ? (
          <p className="text-fg-muted mt-2 max-w-3xl text-[0.9375rem]">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

/** A titled section inside a workspace page, opened by a thin rule. */
export function WorkspaceSection({
  id,
  title,
  description,
  action,
  children,
  className,
}: Readonly<{
  id: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}>) {
  return (
    <section aria-labelledby={`${id}-h`} className={className}>
      <div className="border-border flex flex-wrap items-end justify-between gap-3 border-b pb-2.5">
        <div className="min-w-0">
          <h2 id={`${id}-h`} className="t-h3">
            {title}
          </h2>
          {description ? <p className="t-meta mt-1">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0 text-sm">{action}</div> : null}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  );
}
