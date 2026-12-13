"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";

/**
 * A GET form that applies itself when a control changes, so filtering feels immediate. It is an
 * ordinary form underneath: without JavaScript the submit button still works.
 */
export function LiveForm({ children, ...props }: ComponentProps<"form"> & { children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      {...props}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        // Selects and checkboxes apply at once; number fields apply when they lose focus.
        if (
          t instanceof HTMLSelectElement ||
          (t instanceof HTMLInputElement && t.type === "checkbox")
        )
          ref.current?.requestSubmit();
      }}
      onBlurCapture={(e) => {
        const t = e.target as HTMLElement;
        if (t instanceof HTMLInputElement && t.type === "number" && t.defaultValue !== t.value)
          ref.current?.requestSubmit();
      }}
    >
      {children}
    </form>
  );
}

/**
 * The filter panel: a sidebar that is always open on wide screens and a collapsible section on
 * narrow ones. Markup is a native <details>, so it works before scripts load. The server renders
 * the narrow-screen state, and CSS (`.filter-shell::details-content`) shows the content on wide
 * screens before the script opens it, so neither size shifts the results after first paint. In a
 * browser without that CSS, the closed summary stays clickable until the script opens it.
 */
export function FilterShell({
  summary,
  children,
  defaultOpenNarrow,
}: Readonly<{
  summary: ReactNode;
  children: ReactNode;
  defaultOpenNarrow: boolean;
}>) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 64rem)");
    const sync = () => {
      if (ref.current) ref.current.open = mq.matches ? true : defaultOpenNarrow;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [defaultOpenNarrow]);
  return (
    <details
      ref={ref}
      open={defaultOpenNarrow}
      className="filter-shell group border-border bg-surface rounded-lg border lg:border-0 lg:bg-transparent"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 lg:px-0 lg:pt-0 lg:group-open:pointer-events-none [&::-webkit-details-marker]:hidden">
        {summary}
      </summary>
      {children}
    </details>
  );
}
