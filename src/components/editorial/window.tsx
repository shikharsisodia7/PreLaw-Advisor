import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A window in the manner of a desktop browser: a metal title bar with the three traffic-light
 * controls, a centered title and a content pane. The controls are decoration only, so they are
 * hidden from assistive technology.
 */
export function BrowserWindow({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "border-border-strong bg-surface overflow-hidden rounded-[10px] border shadow-[0_1px_2px_rgb(0_0_0/0.1),0_12px_32px_rgb(20_30_50/0.18)]",
        className,
      )}
    >
      <figcaption className="chrome relative flex h-8 items-center border-b px-3">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-3 w-3 rounded-full border border-[#b8433a] bg-[#ee6a5f]" />
          <span className="h-3 w-3 rounded-full border border-[#b98a22] bg-[#f4bf4f]" />
          <span className="h-3 w-3 rounded-full border border-[#3f9a35] bg-[#61c554]" />
        </span>
        <span className="absolute inset-x-0 text-center text-[0.75rem] font-semibold">{title}</span>
      </figcaption>
      <div>{children}</div>
    </figure>
  );
}
