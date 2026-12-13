import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { formatDayInZone } from "@/lib/advising/time";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { ESSAY_KIND_LABELS, essayLimitsText, parseVersion } from "@/lib/essays";
import { requireUser } from "@/lib/session";
import { essayWithVersion } from "@/server/essays";
import { PrintButton } from "@/components/lsat/print-button";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Print essay" };
export const dynamic = "force-dynamic";

/**
 * A plain, print-ready copy of one essay version (the latest unless `?v=` names another). It
 * prints without the portal chrome; "Save as PDF" in the print dialog exports it.
 */
export default async function EssayPrintPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const user = await requireUser(`/essays/${id}/print`);
  const requested = parseVersion(sp.v);
  const data = await essayWithVersion(user.id, id, requested);
  if (!data) notFound();
  if (requested !== null && !data.version) notFound();
  const { essay, version } = data;
  const kind =
    essay.kind === "other" && essay.customKind
      ? essay.customKind
      : (ESSAY_KIND_LABELS[essay.kind] ?? "Essay");
  const limits = essayLimitsText(essay);
  const versionQuery = version ? `?v=${version.versionNumber}` : "";
  const exportHref = `/api/essays/${essay.id}/export${versionQuery}`;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="t-meta">
          <Link href="/essays" className="hover:underline">
            Essays &amp; statements
          </Link>{" "}
          /{" "}
          <Link href={`/essays/${essay.id}`} className="hover:underline">
            {essay.title}
          </Link>{" "}
          / <span className="text-fg font-semibold">Print</span>
        </nav>
        {version ? (
          <div className="flex flex-wrap gap-2">
            {/* Plain anchor: a file download, not a client-side navigation. */}
            <a href={exportHref} download className={buttonClass("secondary")}>
              Download as text (.txt)
            </a>
            <PrintButton />
          </div>
        ) : null}
      </div>

      {version ? (
        <article className="border-border bg-surface print-plain mx-auto max-w-[46rem] rounded-lg border px-8 py-10 sm:px-12">
          <header className="border-border-strong border-b pb-3">
            <p className="t-eyebrow text-fg-muted text-[0.6875rem]">{kind}</p>
            <h1 className="mt-1 text-[1.5rem] font-bold tracking-tight">{essay.title}</h1>
            <p className="t-meta mt-1">
              Version {version.versionNumber} of {data.versionCount}, saved{" "}
              {formatDayInZone(version.createdAt, DEFAULT_TIME_ZONE)} ·{" "}
              {version.wordCount.toLocaleString("en-US")} words ·{" "}
              {version.characterCount.toLocaleString("en-US")} characters
              {limits ? ` · limit ${limits}` : ""}
            </p>
          </header>
          {essay.promptText ? (
            <section aria-label="Prompt" className="border-border mt-4 border-b pb-4">
              <p className="text-fg-muted text-sm whitespace-pre-line">
                <span className="font-semibold">Prompt: </span>
                {essay.promptText}
              </p>
            </section>
          ) : null}
          <div className="mt-6 font-serif text-[1.0625rem] leading-relaxed whitespace-pre-wrap">
            {version.content}
          </div>
        </article>
      ) : (
        <EmptyState
          title="Nothing to print yet"
          action={
            <Link href={`/essays/${essay.id}`} className="link font-semibold">
              Write a draft
            </Link>
          }
        >
          Save a version of this essay first. Each saved version can be printed or downloaded.
        </EmptyState>
      )}
    </div>
  );
}
