import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Breadcrumbs } from "@/components/editorial/layout";

/**
 * The opening of the explore page: the red band with the page title and one large search field,
 * the way application portals open their search pages. It is a plain GET form, so searching
 * works before scripts load; `hidden` carries state (sort, view) that a new search keeps.
 */
export function ExploreBand({
  title,
  lead,
  query,
  hidden = {},
  children,
}: Readonly<{
  title: ReactNode;
  lead: ReactNode;
  query: string;
  hidden?: Record<string, string | undefined>;
  children?: ReactNode;
}>) {
  return (
    <header className="field-hero masthead">
      <div className="page-x pt-6 pb-10 sm:pt-7 sm:pb-12">
        <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: "Law schools" }]} />
        <p className="t-eyebrow text-field-accent mt-5">Explore</p>
        <h1 className="t-h1 mt-3">{title}</h1>
        <p className="mt-3 max-w-3xl text-[1.0625rem] leading-relaxed text-white/95">{lead}</p>
        <form method="get" action="/schools" role="search" className="mt-7 max-w-4xl">
          <label htmlFor="q" className="mb-2 block text-[0.9375rem] font-semibold">
            Search schools, places, programs and areas of law
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                className="text-fg-muted pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2"
                aria-hidden
              />
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={query}
                placeholder="California part time, privacy law, JD MBA…"
                className="bg-surface text-fg placeholder:text-fg-muted shadow-card h-14 w-full rounded-full border-0 pr-5 pl-12 text-[1.0625rem] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white"
              />
            </div>
            {Object.entries(hidden).map(([k, v]) =>
              v ? <input key={k} type="hidden" name={k} value={v} /> : null,
            )}
            <button
              type="submit"
              className="pill-light h-14 shrink-0 px-8 text-base font-bold hover:opacity-90"
            >
              Search
            </button>
          </div>
        </form>
        {children}
      </div>
    </header>
  );
}
