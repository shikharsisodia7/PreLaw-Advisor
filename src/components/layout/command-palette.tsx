"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useQuickSearch, type SearchItem } from "./quick-search";

/**
 * Quick search for narrow screens, where the utility bar is hidden: a search button that opens
 * the platform's modal dialog (focus is trapped and Escape closes it). Ctrl+K, ⌘K or "/" open
 * it while it is the visible search.
 */
export function CommandPalette() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const open = useCallback(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Two triggers are mounted (utility bar and narrow header); only the visible one answers.
      if (!trigger.current || trigger.current.offsetParent === null) return;
      const typing =
        /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "") ||
        (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (dialog.current?.open) close();
        else open();
      } else if (e.key === "/" && !typing && !dialog.current?.open) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const items = useQuickSearch(q);

  const go = (item: SearchItem | undefined) => {
    if (!item) return;
    close();
    router.push(item.href);
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={open}
        className="nav-icon-button inline-flex h-10 w-10 items-center justify-center rounded-full"
      >
        <Search className="h-5 w-5" aria-hidden />
        <span className="sr-only">Search</span>
      </button>
      <dialog // NOSONAR: backdrop click only; Escape closes the native dialog
        ref={dialog}
        aria-label="Quick search"
        onClose={() => {
          setQ("");
          setActive(0);
        }}
        onClick={(e) => e.target === dialog.current && close()}
        className="bg-surface text-fg border-border-strong m-auto mt-[12vh] w-[min(38rem,calc(100vw-2rem))] rounded-lg border p-0 shadow-[0_20px_60px_rgb(0_0_0/0.35)] backdrop:bg-black/50"
      >
        <div className="border-border flex items-center gap-3 border-b px-4">
          <Search className="text-fg-muted h-5 w-5 shrink-0" aria-hidden />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
            aria-label="Search schools, areas of law, careers and pages"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(items.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(items[active]);
              }
            }}
            placeholder="Search schools, areas of law, careers"
            className="text-fg h-14 w-full bg-transparent text-base outline-none"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Results"
          className="max-h-[22rem] overflow-y-auto p-2"
        >
          {items.length === 0 ? (
            <li className="text-fg-muted px-3 py-6 text-center text-sm">No matches for “{q}”.</li>
          ) : (
            items.map((it, i) => (
              <li
                key={`${it.group}-${it.href}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => go(it)}
                onKeyDown={(e) => e.key === "Enter" && go(it)}
                className={`flex cursor-pointer items-baseline justify-between gap-4 rounded-md px-3 py-2.5 ${
                  i === active ? "bg-primary text-on-primary" : ""
                }`}
              >
                <span className="min-w-0 truncate font-semibold">{it.label}</span>
                <span
                  className={`shrink-0 text-xs ${i === active ? "text-on-primary/90" : "text-fg-muted"}`}
                >
                  {it.hint || it.group}
                </span>
              </li>
            ))
          )}
        </ul>
        <p className="text-fg-muted border-border border-t px-4 py-2 text-xs">
          ↑↓ to move · Enter to open · Esc to close
        </p>
      </dialog>
    </>
  );
}
