import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Data table primitives. The wrapper scrolls horizontally on narrow screens (the page never
 * does), numbers are tabular, and a caption is required so screen readers announce the table.
 */
export function DataTable({
  caption,
  captionHidden = false,
  children,
  className,
}: {
  caption: ReactNode;
  captionHidden?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-border relative w-full overflow-x-auto border-y", className)}>
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className={cn("t-meta py-2 text-left", captionHidden && "sr-only")}>
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-border bg-surface-muted text-fg-muted border-b px-3 py-2 text-xs font-bold tracking-wide whitespace-nowrap uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return (
    <td className={cn("border-border border-b px-3 py-2.5 align-top", className)} {...props} />
  );
}

/** Right-aligned numeric cell. */
export function TdNum({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("num border-border border-b px-3 py-2.5 text-right align-top", className)}
      {...props}
    />
  );
}
