import type { ReactNode } from "react";
import { AlertTriangle, Lock } from "lucide-react";
import { cn } from "@/lib/cn";

export function EmptyState({
  title,
  children,
  action,
  icon,
  className,
}: Readonly<{
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "border-border-strong/60 bg-surface-muted flex flex-col items-start rounded-lg border border-dashed px-6 py-7 text-left",
        className,
      )}
    >
      {icon ? (
        <div className="text-fg-muted mb-3" aria-hidden>
          {icon}
        </div>
      ) : null}
      <h3 className="t-h3">{title}</h3>
      {children ? <div className="text-fg-muted mt-2 max-w-xl text-sm">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  children,
  action,
}: Readonly<{
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}>) {
  return (
    <div
      role="alert"
      className="border-danger/30 bg-danger-soft flex flex-col items-center rounded-xl border px-6 py-10 text-center"
    >
      <AlertTriangle className="text-danger mb-3 h-8 w-8" strokeWidth={1.6} aria-hidden />
      <h3 className="text-fg text-lg font-bold">{title}</h3>
      {children ? <div className="text-fg-muted mt-1 max-w-md text-sm">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PermissionDenied({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <div className="mx-auto max-w-lg py-16">
      <div className="border-border bg-surface flex flex-col items-center rounded-xl border px-6 py-10 text-center">
        <Lock className="text-fg-muted mb-3 h-8 w-8" strokeWidth={1.6} aria-hidden />
        <h1 className="text-2xl font-bold">You don&rsquo;t have access to this page</h1>
        <p className="text-fg-muted mt-2 text-sm">
          {children ?? "This area is limited to PreLaw Advisor data administrators."}
        </p>
      </div>
    </div>
  );
}

export function Skeleton({ className }: Readonly<{ className?: string }>) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

export function SkeletonRows({ rows = 6 }: Readonly<{ rows?: number }>) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}
