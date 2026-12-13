import Link from "next/link";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { formatDateOnly } from "@/lib/deadlines";
import {
  AUDIENCE_LABELS,
  CATEGORY_LABELS,
  RESOURCE_TYPE_LABELS,
  isCategory,
} from "@/lib/resources/labels";
import type { PublicResource } from "@/server/resources";
import { categoryHref } from "@/lib/resources/filters";
import { safeExternalUrl } from "@/components/data/source";

/** What the reader can do with a resource: saved state and the action to change it. */
export type ResourceSaveState =
  | { kind: "anonymous"; signInHref: string }
  | { kind: "saved"; remove: () => Promise<void> }
  | { kind: "unsaved"; save: () => Promise<void> };

/** "Verified Dec 12, 2026" or why it is not machine-verified. Never invents a date. */
export function verificationText(r: Pick<PublicResource, "verificationStatus" | "lastVerifiedOn">) {
  if (r.verificationStatus === "verified" && r.lastVerifiedOn)
    return `Link and description checked ${formatDateOnly(r.lastVerifiedOn)}`;
  return "Not machine-verified: the site blocks automated checks. Confirm on the page itself.";
}

/** A note when the latest link check found a problem. Blocked checks are not problems. */
export function linkProblem(r: Pick<PublicResource, "linkStatus">): string | null {
  if (r.linkStatus === "broken")
    return "Our latest check could not find this page. It is waiting for review; the organization may have moved it.";
  if (r.linkStatus === "moved")
    return "This address now redirects to a different page. It is waiting for review.";
  if (r.linkStatus === "unreachable")
    return "The site did not respond to our latest check. It may be temporarily down.";
  return null;
}

export function ExternalResourceLink({
  r,
  className = "link font-bold",
}: Readonly<{
  r: Pick<PublicResource, "title" | "sourceUrl" | "organization">;
  className?: string;
}>) {
  const href = safeExternalUrl(r.sourceUrl);
  if (!href) return <span className="font-bold">{r.title}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {r.title}
      <ExternalLink className="ml-1 inline h-3.5 w-3.5 align-[-0.1em]" aria-hidden />
      <span className="sr-only"> (opens {r.organization}&rsquo;s site in a new tab)</span>
    </a>
  );
}

function SaveControl({ title, save }: Readonly<{ title: string; save?: ResourceSaveState }>) {
  if (!save) return null;
  if (save.kind === "anonymous")
    return (
      <Link
        href={save.signInHref}
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <Bookmark className="h-4 w-4" aria-hidden />
        Sign in to save
        <span className="sr-only"> {title}</span>
      </Link>
    );
  if (save.kind === "saved")
    return (
      <form action={save.remove} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href="/saved-resources"
          className="text-success inline-flex items-center gap-1 text-sm font-semibold hover:underline"
        >
          <BookmarkCheck className="h-4 w-4" aria-hidden />
          Saved<span className="sr-only">: {title}. Open your saved resources</span>
        </Link>
        <button
          type="submit"
          className="text-fg-muted hover:text-fg text-sm font-semibold hover:underline"
        >
          Remove<span className="sr-only"> {title} from saved resources</span>
        </button>
      </form>
    );
  return (
    <form action={save.save}>
      <button
        type="submit"
        className="text-fg hover:text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <Bookmark className="h-4 w-4" aria-hidden />
        Save<span className="sr-only"> {title}</span>
      </button>
    </form>
  );
}

/** One resource as a structured list row: link, organization, description, facts, save. */
export function ResourceRow({
  r,
  save,
  headingLevel = 3,
}: Readonly<{ r: PublicResource; save?: ResourceSaveState; headingLevel?: 2 | 3 | 4 }>) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const problem = linkProblem(r);
  return (
    <li className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <H className="text-[1.0625rem] leading-snug">
          <ExternalResourceLink r={r} />
        </H>
        <p className="text-fg-muted text-sm">{r.organization}</p>
        <p className="mt-2 max-w-3xl text-[0.9375rem]">{r.description}</p>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-fg-muted">Type:</dt>
            <dd>{RESOURCE_TYPE_LABELS[r.resourceType]}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-fg-muted">For:</dt>
            <dd>{AUDIENCE_LABELS[r.audience]}</dd>
          </div>
          <div className="flex min-w-0 gap-1.5">
            <dt className="text-fg-muted">Topics:</dt>
            <dd className="min-w-0">
              {r.categories.filter(isCategory).map((c, i) => (
                <span key={c}>
                  {i ? ", " : ""}
                  <Link className="link" href={categoryHref(c)}>
                    {CATEGORY_LABELS[c]}
                  </Link>
                </span>
              ))}
            </dd>
          </div>
        </dl>
        <p className="t-meta mt-1.5">{verificationText(r)}</p>
        {problem ? (
          <p
            role="note"
            className="border-warning/40 bg-warning-soft mt-2 max-w-3xl rounded-md border px-3 py-2 text-sm"
          >
            {problem}
          </p>
        ) : null}
      </div>
      <div className="sm:pt-1 sm:text-right">
        <SaveControl title={r.title} save={save} />
      </div>
    </li>
  );
}
