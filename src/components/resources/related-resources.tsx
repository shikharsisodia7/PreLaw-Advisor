import Link from "next/link";
import { categoryHref } from "@/lib/resources/filters";
import {
  CATEGORY_LABELS,
  type OrganizationType,
  type ResourceCategory,
} from "@/lib/resources/labels";
import { relatedResources } from "@/server/resources";
import { ExternalResourceLink } from "./resource-row";

/**
 * A short list of official outside resources for a page's topic, from the Resource Library.
 * It is a server component; it renders nothing when the library has no match (or the table is
 * not there yet), so it never leaves an empty box on the page.
 */
export async function RelatedResources({
  categories,
  title = "Official resources",
  limit = 4,
  audience,
  organizationTypes,
  description,
  className,
  headingLevel = 2,
}: Readonly<{
  categories: readonly ResourceCategory[];
  title?: string;
  limit?: number;
  audience?: "students" | "advisors";
  organizationTypes?: readonly OrganizationType[];
  /** Replaces the first sentence of the standard note. */
  description?: string;
  className?: string;
  headingLevel?: 2 | 3;
}>) {
  let rows: Awaited<ReturnType<typeof relatedResources>> = [];
  try {
    rows = await relatedResources(categories, { limit, audience, organizationTypes });
  } catch (err) {
    // Contextual extras must never take the page down with them.
    console.error("related resources unavailable", (err as Error)?.message);
    return null;
  }
  if (!rows.length) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const primary = categories[0];
  return (
    <aside
      aria-label={title}
      className={`border-border bg-surface rounded-lg border px-5 py-4 ${className ?? ""}`}
    >
      <H className="t-h3">{title}</H>
      <p className="t-meta mt-1">
        {description ?? "External pages from the organizations that publish them."} PreLaw Advisor
        is not affiliated with them; confirm dates, fees and rules on each page.
      </p>
      <ul className="divide-border mt-2 divide-y">
        {rows.map((r) => (
          <li key={r.id} className="py-2.5">
            <ExternalResourceLink r={r} className="link font-semibold" />
            <p className="text-fg-muted text-sm">{r.organization}</p>
          </li>
        ))}
      </ul>
      {primary ? (
        <p className="mt-2 text-sm">
          <Link className="link font-semibold" href={categoryHref(primary)}>
            More {CATEGORY_LABELS[primary]} resources in the Resource Library
          </Link>
        </p>
      ) : null}
    </aside>
  );
}
