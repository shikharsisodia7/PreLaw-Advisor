import { useId, type ComponentProps, type ReactNode } from "react";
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
}: Readonly<{
  caption: ReactNode;
  captionHidden?: boolean;
  children: ReactNode;
  className?: string;
}>) {
  const id = useId();
  // The scroll container is focusable so keyboard users can scroll a wide table (WCAG 2.1.1).
  return (
    <div
      role="region"
      aria-labelledby={id}
      tabIndex={0}
      className={cn(
        "border-border focus-visible:ring-primary relative w-full overflow-x-auto border-y focus-visible:ring-2 focus-visible:outline-none",
        className,
      )}
    >
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption id={id} className={cn("t-meta py-2 text-left", captionHidden && "sr-only")}>
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

/**
 * A horizontally scrolling wrapper for a wide table or block. It takes keyboard focus so the
 * content can be scrolled without a mouse (WCAG 2.1.1), and it is a named region so the focus
 * stop is announced. Name it with the id of the heading it sits under, or with a label.
 */
export function ScrollRegion({
  labelledBy,
  label,
  className,
  children,
}: Readonly<{ labelledBy?: string; label?: string; className?: string; children: ReactNode }>) {
  return (
    <div
      role="region"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      tabIndex={0}
      className={cn(
        "focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-border bg-surface-muted text-fg border-b px-3 py-2.5 text-[0.8125rem] font-bold whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-border border-b px-3 py-3 align-top", className)} {...props} />;
}

/** Right-aligned numeric cell. */
export function TdNum({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("num border-border border-b px-3 py-3 text-right align-top", className)}
      {...props}
    />
  );
}
