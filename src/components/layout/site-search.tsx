"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useQuickSearch, type SearchItem } from "./quick-search";

/**
 * The utility-bar search field: a combobox (ARIA 1.2 pattern) with a list of suggestions.
 * Arrow keys move through suggestions, Enter opens the highlighted one (or searches the
 * directory for the phrase), Escape closes the list and then clears the field. Ctrl+K, ⌘K or
 * "/" focus it from anywhere on the page.
 */
export function SiteSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  const items = useQuickSearch(q);
  const showList = open && q.trim().length >= 2;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Only the visible search answers (the narrow-screen dialog has its own trigger).
      if (!input.current || input.current.offsetParent === null) return;
      const el = e.target as HTMLElement | null;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "") || el?.isContentEditable;
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        input.current.focus();
        input.current.select();
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const reset = () => {
    setOpen(false);
    setQ("");
    setActive(-1);
    input.current?.blur();
  };
  const go = (item: SearchItem | undefined) => {
    if (!item) return;
    reset();
    router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === "Enter") {
      if (q.trim().length < 2) return;
      e.preventDefault();
      // No suggestion highlighted: search the directory for the phrase (the first option).
      go(items[Math.max(0, active)]);
    } else if (e.key === "Escape") {
      // A search input clears itself on Escape; keep the text while the list is only closing.
      if (showList) {
        e.preventDefault();
        setOpen(false);
      } else setQ("");
      setActive(-1);
    }
  };

  return (
    <div ref={wrap} className="relative w-[min(26rem,34vw)]">
      <form
        role="search"
        aria-label="Site"
        action="/schools"
        method="get"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim().length >= 2) go(items[Math.max(0, active)]);
        }}
      >
        <label htmlFor={`${listId}-input`} className="sr-only">
          Search law schools, areas of law, careers and pages
        </label>
        <Search
          className="text-fg-muted pointer-events-none absolute top-1/2 left-3.5 h-[1.125rem] w-[1.125rem] -translate-y-1/2"
          aria-hidden
        />
        <input
          ref={input}
          id={`${listId}-input`}
          name="q"
          type="search"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search schools, areas of law, careers"
          className="site-search-input bg-surface text-fg placeholder:text-fg-muted h-10 w-full rounded-full border-[1.5px] pr-14 pl-10 text-[0.9375rem]"
        />
        <kbd className="border-border text-fg-muted pointer-events-none absolute top-1/2 right-3.5 hidden -translate-y-1/2 rounded border px-1.5 text-[0.6875rem] xl:block">
          Ctrl K
        </kbd>
      </form>
      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!showList}
        // The input keeps focus and handles the keyboard (aria-activedescendant). Each option holds
        // a link, kept out of the tab order, for pointer selection (cmd/ctrl-click opens a new tab).
        onMouseDown={(e) => e.preventDefault()}
        className="bg-surface text-fg border-border-strong shadow-card absolute top-[calc(100%+0.375rem)] left-0 z-[60] max-h-[24rem] w-[max(100%,30rem)] overflow-y-auto rounded-lg border p-1.5"
      >
        {items.map((it, i) => (
          <li
            key={`${it.group}-${it.href}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseMove={() => setActive(i)}
            className={`rounded-md ${i === active ? "bg-primary text-on-primary" : ""}`}
          >
            <Link
              href={it.href}
              tabIndex={-1}
              onClick={reset}
              className="flex items-baseline justify-between gap-4 px-3 py-2.5"
            >
              <span className="min-w-0 truncate font-semibold">{it.label}</span>
              <span
                className={`shrink-0 text-xs ${i === active ? "text-on-primary" : "text-fg-muted"}`}
              >
                {it.group === "Pages" || it.group === "Search" ? it.hint : it.hint || it.group}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        {showList ? `${items.length} suggestions` : ""}
      </p>
    </div>
  );
}
