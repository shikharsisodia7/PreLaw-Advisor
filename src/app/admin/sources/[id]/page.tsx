import { requireAdminPage } from "@/lib/session";
import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { dataSources, sourceSnapshots } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { htmlToText } from "@/ingest/admissions/extract";
import { safeExternalUrl } from "@/components/data/source";
import { AdminHeader } from "@/components/admin/admin-ui";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";

export const dynamic = "force-dynamic";

/**
 * Source inspection. Archived content is rendered only as escaped plain text (never as HTML),
 * so crawled pages cannot inject markup or scripts into the admin console.
 */
export default async function SnapshotPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  await requireAdminPage("/admin/sources/id");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const db = getDb();
  const row = (
    await db
      .select({ s: sourceSnapshots, org: dataSources.organization })
      .from(sourceSnapshots)
      .innerJoin(dataSources, eq(dataSources.id, sourceSnapshots.dataSourceId))
      .where(eq(sourceSnapshots.id, id))
      .limit(1)
  )[0];
  if (!row) notFound();
  const { s } = row;
  let raw = s.rawContent;
  if (!raw && s.rawReference?.startsWith("snapshot:")) {
    const ref = s.rawReference.slice(9);
    if (z.string().uuid().safeParse(ref).success)
      raw =
        (
          await db
            .select({ c: sourceSnapshots.rawContent })
            .from(sourceSnapshots)
            .where(eq(sourceSnapshots.id, ref))
            .limit(1)
        )[0]?.c ?? null;
  }
  let preview = "Binary content (spreadsheet or PDF) — open the official source to view it.";
  if (raw && /html|text|json/i.test(s.contentType ?? "")) {
    const text = unpackSnapshotBytes(raw).toString("utf8");
    preview = /html/i.test(s.contentType ?? "") ? htmlToText(text) : text;
    preview = preview.slice(0, 20000);
  }
  const used = await db.execute<{ t: string; n: number }>(sql`
    select 'admissions_statistics' as t, count(*)::int as n from admissions_statistics where snapshot_id = ${id}
    union all select 'employment_reports', count(*)::int from employment_reports where snapshot_id = ${id}
    union all select 'bar_passage_reports', count(*)::int from bar_passage_reports where snapshot_id = ${id}
    union all select 'tuition_costs', count(*)::int from tuition_costs where snapshot_id = ${id}
    union all select 'candidate_changes', count(*)::int from candidate_changes where snapshot_id = ${id}`);
  const href = safeExternalUrl(s.url);
  return (
    <div className="space-y-5">
      <AdminHeader
        title={s.title}
        description="A stored copy of an official source, as retrieved. Records cite it as their evidence."
        back={{ href: "/admin/sources", label: "Sources" }}
      />
      <dl className="border-border bg-surface-muted grid gap-x-6 gap-y-1.5 rounded-lg border px-5 py-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-fg-muted inline">Organization: </dt>
          <dd className="inline">{row.org}</dd>
        </div>
        <div>
          <dt className="text-fg-muted inline">Retrieved: </dt>
          <dd className="inline">{new Date(s.retrievedAt).toLocaleString("en-US")}</dd>
        </div>
        <div>
          <dt className="text-fg-muted inline">HTTP: </dt>
          <dd className="inline">
            {s.httpStatus ?? "—"} · {s.contentType ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-fg-muted inline">Size: </dt>
          <dd className="inline">{s.byteSize?.toLocaleString() ?? "—"} bytes</dd>
        </div>
        <div>
          <dt className="text-fg-muted inline">Effective: </dt>
          <dd className="inline">{s.effectiveCycle ?? s.effectiveYear ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-fg-muted inline">Parser: </dt>
          <dd className="inline">{s.parserVersion ?? "—"}</dd>
        </div>
        <div className="break-all sm:col-span-2">
          <dt className="text-fg-muted inline">SHA-256: </dt>
          <dd className="inline font-mono text-xs">{s.contentHash}</dd>
        </div>
        <div className="break-all sm:col-span-2">
          <dt className="text-fg-muted inline">URL: </dt>
          <dd className="inline">
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer" className="link">
                {s.url}
              </a>
            ) : (
              s.url
            )}
          </dd>
        </div>
      </dl>
      <p className="text-fg-muted text-sm">
        Records citing this snapshot:{" "}
        {used.rows
          .filter((u) => u.n)
          .map((u) => `${u.t} (${u.n})`)
          .join(", ") || "none"}
      </p>
      <h2 className="t-h3 border-border border-b pb-2.5">Content preview</h2>
      <pre
        tabIndex={0}
        aria-label="Content preview"
        className="border-border bg-surface-muted focus-visible:ring-primary relative max-h-[60vh] overflow-auto rounded-lg border p-4 text-xs whitespace-pre-wrap focus-visible:ring-2 focus-visible:outline-none"
      >
        {preview}
      </pre>
    </div>
  );
}
