import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("border-border bg-surface rounded-lg border p-4 sm:p-5", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  as: As = "h2",
  id,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  as?: "h2" | "h3";
  id?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <As
          id={id}
          className={As === "h2" ? "text-[1.0625rem] font-semibold" : "text-base font-semibold"}
        >
          {title}
        </As>
        {description ? <p className="text-fg-muted mt-1 text-sm">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sub,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-border bg-band-warm rounded-lg border px-3.5 py-3", className)}>
      <div className="t-eyebrow text-fg-muted">{label}</div>
      <div className="num text-fg mt-1 text-[1.5rem] leading-tight font-semibold">{value}</div>
      {sub ? <div className="text-fg-muted mt-0.5 text-xs">{sub}</div> : null}
    </div>
  );
}
