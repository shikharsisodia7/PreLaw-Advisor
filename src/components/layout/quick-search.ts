"use client";

import { useEffect, useMemo, useState } from "react";
import { DIRECTORY_LINK, NAV_GROUPS, UTILITY_GROUPS } from "./nav-data";

export type SearchItem = {
  href: string;
  label: string;
  hint: string;
  group: "Search" | "Pages" | "Schools" | "Areas of law" | "Careers";
};

/** Every public destination in the navigation, once, as a searchable page. */
export const PAGE_INDEX: SearchItem[] = (() => {
  const seen = new Set<string>();
  const out: SearchItem[] = [];
  const add = (href: string, label: string, hint: string) => {
    const path = href.split(/[?#]/)[0]!;
    if (seen.has(path)) return;
    seen.add(path);
    out.push({ href, label, hint, group: "Pages" });
  };
  add(DIRECTORY_LINK.href, "Law school directory", "Search and filter every school");
  for (const g of [...NAV_GROUPS, ...UTILITY_GROUPS])
    for (const l of g.links) add(l.href, l.label, l.description);
  return out;
})();

type ApiResult = {
  schools: { slug: string; name: string; city: string | null; state: string | null }[];
  areas: { slug: string; name: string }[];
  careers?: { slug: string; title: string }[];
};

/** Turns the quick-search API response into options, in a stable order. */
export function toItems(data: ApiResult): SearchItem[] {
  return [
    ...data.schools.map((s) => ({
      href: `/schools/${s.slug}`,
      label: s.name,
      hint: [s.city, s.state].filter(Boolean).join(", ") || "Law school",
      group: "Schools" as const,
    })),
    ...data.areas.map((a) => ({
      href: `/areas-of-law/${a.slug}`,
      label: a.name,
      hint: "Area of law",
      group: "Areas of law" as const,
    })),
    ...(data.careers ?? []).map((c) => ({
      href: `/careers/${c.slug}`,
      label: c.title,
      hint: "Legal career",
      group: "Careers" as const,
    })),
  ];
}

/** Pages whose name or description contains every word typed. */
export function matchPages(term: string, pages: SearchItem[] = PAGE_INDEX): SearchItem[] {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return pages;
  return pages.filter((p) => {
    const text = `${p.label} ${p.hint}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/**
 * Suggestions for what has been typed: a directory search for the whole phrase, then matching
 * schools, areas of law and careers from the server, then matching pages. Requests are debounced
 * and cancelled when the text changes; offline or rate-limited, the page matches still show.
 */
export function useQuickSearch(q: string, { withDirectory = true } = {}) {
  const [found, setFound] = useState<SearchItem[]>([]);
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/quick-search?q=${encodeURIComponent(term)}`, {
          signal: ctl.signal,
        });
        setFound(toItems((await res.json()) as ApiResult));
      } catch {
        // Aborted or offline: keep what is shown.
      }
    }, 140);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [term]);

  return useMemo(() => {
    if (term.length < 2) return PAGE_INDEX.slice(0, 8);
    const directory: SearchItem[] = withDirectory
      ? [
          {
            href: `/schools?q=${encodeURIComponent(term)}`,
            label: `Search the directory for “${term}”`,
            hint: "Law schools",
            group: "Search",
          },
        ]
      : [];
    return [...directory, ...found, ...matchPages(term).slice(0, 6)];
  }, [term, found, withDirectory]);
}
