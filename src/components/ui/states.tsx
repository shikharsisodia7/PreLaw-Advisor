import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Lock } from "lucide-react";
import { cn } from "@/lib/cn";

export function EmptyState({
  title,
  children,
  action,
  icon,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-border-strong bg-surface flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center",
        className,
      )}
    >
      <div className="text-fg-muted mb-3" aria-hidden>
        {icon ?? <Inbox className="h-8 w-8" strokeWidth={1.6} />}
      </div>
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      {children ? <div className="text-fg-muted mt-1 max-w-md text-sm">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  children,
  action,
}: {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="border-danger/30 bg-danger-soft flex flex-col items-center rounded-xl border px-6 py-10 text-center"
    >
      <AlertTriangle className="text-danger mb-3 h-8 w-8" strokeWidth={1.6} aria-hidden />
      <h3 className="text-fg font-serif text-lg font-semibold">{title}</h3>
      {children ? <div className="text-fg-muted mt-1 max-w-md text-sm">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PermissionDenied({ children }: { children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg py-16">
      <div className="border-border bg-surface flex flex-col items-center rounded-xl border px-6 py-10 text-center">
        <Lock className="text-fg-muted mb-3 h-8 w-8" strokeWidth={1.6} aria-hidden />
        <h1 className="font-serif text-2xl font-semibold">
          You don&rsquo;t have access to this page
        </h1>
        <p className="text-fg-muted mt-2 text-sm">
          {children ?? "This area is limited to PreLaw Advisor data administrators."}
        </p>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}
