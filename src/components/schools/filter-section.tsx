import type { ComponentProps, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { controlClass } from "@/components/ui/form";

/**
 * One group in the explore page's filter column: a disclosure with a rule beneath it, the way
 * portal search pages stack their filter groups. It is a native <details>, so it opens and
 * closes without JavaScript. A group that holds an applied filter opens by default and says how
 * many it holds.
 */
export function FilterSection({
  title,
  applied = 0,
  open = false,
  children,
}: Readonly<{
  title: string;
  applied?: number;
  open?: boolean;
  children: ReactNode;
}>) {
  return (
    <details open={open || applied > 0} className="group/filter border-border border-b">
      <summary className="hover:text-primary flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-[0.9375rem] font-bold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {title}
          {applied > 0 ? (
            <span className="bg-primary text-on-primary num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] leading-none font-bold">
              {applied}
              <span className="sr-only"> applied</span>
            </span>
          ) : null}
        </span>
        <ChevronDown
          className="text-fg-muted h-4 w-4 shrink-0 transition-transform group-open/filter:rotate-180"
          aria-hidden
        />
      </summary>
      <fieldset className="min-w-0 space-y-3 pb-5">
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </details>
  );
}

/** A small label above a control inside a filter group. */
export function FilterLabel({
  htmlFor,
  children,
}: Readonly<{ htmlFor: string; children: ReactNode }>) {
  return (
    <label htmlFor={htmlFor} className="text-fg mb-1 block text-[0.8125rem] font-semibold">
      {children}
    </label>
  );
}

/** A compact select for the filter column and results bar (the shared Select is 44px tall). */
export function CompactSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(controlClass.replace("w-full", ""), "h-10 py-1.5 pr-8", className ?? "w-full")}
      {...props}
    >
      {children}
    </select>
  );
}

/** A compact number field for ranges and minimums in the filter column. */
export function CompactInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlClass, "h-10 py-1.5", className)} {...props} />;
}
