"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

type Item = {
  href: string;
  label: string;
  hint: string;
  group: "Pages" | "Schools" | "Areas of law";
};

const PAGES: Item[] = [
  {
    href: "/schools",
    label: "Law school directory",
    hint: "Search and filter every school",
    group: "Pages",
  },
  { href: "/compare", label: "Compare schools", hint: "Up to four side by side", group: "Pages" },
  {
    href: "/areas-of-law",
    label: "Areas of law",
    hint: "What lawyers do, and where it is taught",
    group: "Pages",
  },
  {
    href: "/degrees",
    label: "Degrees and program types",
    hint: "J.D. formats, LL.M. and more",
    group: "Pages",
  },
  {
    href: "/costs-and-outcomes",
    label: "Costs and outcomes",
    hint: "Tuition, employment, bar passage",
    group: "Pages",
  },
  {
    href: "/admissions-guide",
    label: "Admissions guide",
    hint: "How an application is put together",
    group: "Pages",
  },
  {
    href: "/planner",
    label: "Application planner",
    hint: "Checklists, essays, deadlines",
    group: "Pages",
  },
  {
    href: "/world",
    label: "Law schools worldwide",
    hint: "Schools in over a hundred countries",
    group: "Pages",
  },
  {
    href: "/methodology",
    label: "Data and methodology",
    hint: "Where every figure comes from",
    group: "Pages",
  },
];

/**
 * Quick search: press Ctrl+K (or ⌘K, or "/") anywhere to jump to a school, an area of law or a
 * page. It uses the platform's modal dialog, so focus is trapped and Escape closes it.
 */
export function CommandPalette({ variant = "icon" }: Readonly<{ variant?: "icon" | "utility" }>) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Item[]>([]);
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

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/quick-search?q=${encodeURIComponent(q.trim())}`, {
          signal: ctl.signal,
        });
        const data = (await res.json()) as {
          schools: { slug: string; name: string; city: string | null; state: string | null }[];
          areas: { slug: string; name: string }[];
        };
        setFound([
          ...data.schools.map((s) => ({
            href: `/schools/${s.slug}`,
            label: s.name,
            hint: [s.city, s.state].filter(Boolean).join(", "),
            group: "Schools" as const,
          })),
          ...data.areas.map((a) => ({
            href: `/areas-of-law/${a.slug}`,
            label: a.name,
            hint: "Area of law",
            group: "Areas of law" as const,
          })),
        ]);
        setActive(0);
      } catch {
        // Aborted or offline: keep what is shown.
      }
    }, 140);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const items = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return PAGES;
    const pages = PAGES.filter((p) => `${p.label} ${p.hint}`.toLowerCase().includes(term));
    return [...found, ...pages];
  }, [q, found]);

  const go = (item: Item | undefined) => {
    if (!item) return;
    close();
    router.push(item.href);
  };

  return (
    <>
      {variant === "utility" ? (
        <button
          ref={trigger}
          type="button"
          onClick={open}
          className="text-fg flex h-7 w-72 items-center gap-2 rounded-full bg-white px-3 text-left text-[0.8125rem] hover:ring-2 hover:ring-white/40"
        >
          <Search className="h-4 w-4 shrink-0 text-[#55585e]" aria-hidden />
          <span className="flex-1 truncate text-[#55585e]">Search schools, areas, pages</span>
          <kbd className="rounded border border-[#dcdcde] px-1.5 text-[0.6875rem] text-[#55585e]">
            Ctrl K
          </kbd>
        </button>
      ) : (
        <button
          ref={trigger}
          type="button"
          onClick={open}
          className="hover:bg-band inline-flex h-10 w-10 items-center justify-center rounded-full"
        >
          <Search className="h-5 w-5" aria-hidden />
          <span className="sr-only">Search</span>
        </button>
      )}
      <dialog // NOSONAR: backdrop click only; Escape closes the native dialog
        ref={dialog}
        aria-label="Quick search"
        onClose={() => {
          setQ("");
          setFound([]);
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
            aria-label="Search schools, areas of law and pages"
            value={q}
            onChange={(e) => setQ(e.target.value)}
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
            placeholder="Search schools, areas of law, pages"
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
                  {it.group === "Pages" ? it.hint : it.hint || it.group}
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
