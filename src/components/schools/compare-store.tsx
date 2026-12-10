"use client";

import Link from "next/link";
import { useCallback, useSyncExternalStore } from "react";
import { Columns3, Plus, X, Check } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Comparison selection (up to 4 schools) kept in localStorage — a per-viewer convenience.
 * The comparison page itself is driven by the URL (?schools=a,b,c), so it is shareable.
 */
const KEY = "pla-compare";
export const MAX_COMPARE = 4;
type Item = { slug: string; name: string };

function read(): Item[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v)
      ? v
          .filter((x) => typeof x?.slug === "string" && typeof x?.name === "string")
          .slice(0, MAX_COMPARE)
      : [];
  } catch {
    return [];
  }
}

let cache: Item[] | null = null;
let cacheRaw: string | null = null;
function snapshot(): Item[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (cache === null || raw !== cacheRaw) {
    cacheRaw = raw;
    cache = read();
  }
  return cache;
}
const EMPTY: Item[] = [];

function write(items: Item[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_COMPARE)));
  } catch {
    // Storage unavailable: selection will not persist.
  }
  window.dispatchEvent(new Event("pla-compare"));
}

function subscribe(cb: () => void) {
  window.addEventListener("pla-compare", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("pla-compare", cb);
    window.removeEventListener("storage", cb);
  };
}

export function useCompare() {
  const items = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const toggle = useCallback((item: Item) => {
    const cur = read();
    if (cur.some((c) => c.slug === item.slug)) write(cur.filter((c) => c.slug !== item.slug));
    else if (cur.length < MAX_COMPARE) write([...cur, item]);
  }, []);
  const clear = useCallback(() => write([]), []);
  return { items, toggle, clear };
}

/** The tooltip: why the button is disabled, or (when the label is hidden) what it does. */
function compareButtonTitle(
  full: boolean,
  compact: boolean,
  selected: boolean,
): string | undefined {
  if (full) return `You can compare up to ${MAX_COMPARE} schools`;
  if (!compact) return undefined;
  return selected ? "In your comparison: remove" : "Add to comparison";
}
export function CompareToggle({
  slug,
  name,
  compact = false,
}: Readonly<{
  slug: string;
  name: string;
  compact?: boolean;
}>) {
  const { items, toggle } = useCompare();
  const selected = items.some((i) => i.slug === slug);
  const full = !selected && items.length >= MAX_COMPARE;
  return (
    <button
      type="button"
      onClick={() => toggle({ slug, name })}
      disabled={full}
      aria-pressed={selected}
      title={compareButtonTitle(full, compact, selected)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50",
        compact ? "h-9 w-9 justify-center" : "h-10 px-5",
        selected ? "pill-dark" : "pill-outline hover:opacity-70",
      )}
    >
      {selected ? (
        <Check className="h-4 w-4" aria-hidden />
      ) : (
        <Plus className="h-4 w-4" aria-hidden />
      )}
      <span className={compact ? "sr-only" : undefined}>{selected ? "Comparing" : "Compare"}</span>
      <span className="sr-only"> {name}</span>
    </button>
  );
}

export function CompareTray() {
  const { items, toggle, clear } = useCompare();
  if (items.length === 0) return null;
  const href = `/compare?schools=${items.map((i) => i.slug).join(",")}`;
  return (
    <div
      role="region"
      aria-label="Schools selected for comparison"
      className="border-primary bg-surface shadow-card fixed inset-x-0 bottom-0 z-30 border-t-2"
    >
      <div className="page-x flex flex-wrap items-center gap-2 py-3">
        <Columns3 className="text-fg-muted h-5 w-5" aria-hidden />
        <span className="text-sm font-bold">
          Compare ({items.length}/{MAX_COMPARE}):
        </span>
        <ul className="flex flex-1 flex-wrap gap-1.5">
          {items.map((i) => (
            <li key={i.slug}>
              <span className="border-border-strong bg-surface inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-2.5 text-xs font-semibold">
                <span className="max-w-[12rem] truncate">{i.name}</span>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  className="hover:bg-border rounded-full p-0.5"
                  aria-label={`Remove ${i.name} from comparison`}
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={clear} className="text-fg-muted hover:text-fg text-sm">
          Clear
        </button>
        <Link
          href={href}
          aria-disabled={items.length < 2}
          className={cn(
            "rounded-full px-5 py-2 text-sm font-bold",
            items.length < 2
              ? "bg-surface-muted text-fg-muted pointer-events-none"
              : "pill-dark hover:bg-primary-strong hover:border-primary-strong",
          )}
        >
          {items.length < 2 ? "Add one more" : "Compare now"}
        </Link>
      </div>
    </div>
  );
}
