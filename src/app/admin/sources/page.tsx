import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { desc, eq, ilike } from "drizzle-orm";
import { dataSources, sourceSnapshots } from "@/db/schema";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

export default async function SourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/sources");
  const sp = await searchParams;
  const q = sp.q?.slice(0, 100);
  const db = getDb();
  const [sources, snaps] = await Promise.all([
    db.select().from(dataSources),
    db
      .select({
        id: sourceSnapshots.id,
        title: sourceSnapshots.title,
        url: sourceSnapshots.url,
        retrievedAt: sourceSnapshots.retrievedAt,
        byteSize: sourceSnapshots.byteSize,
        org: dataSources.organization,
        year: sourceSnapshots.effectiveYear,
      })
      .from(sourceSnapshots)
      .innerJoin(dataSources, eq(dataSources.id, sourceSnapshots.dataSourceId))
      .where(q ? ilike(sourceSnapshots.title, `%${q.replace(/[%_\\]/g, "\\$&")}%`) : undefined)
      .orderBy(desc(sourceSnapshots.retrievedAt))
      .limit(100),
  ]);
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-xl font-semibold">Registered sources</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {sources.map((s) => (
            <li key={s.id} className="border-border bg-surface rounded-xl border p-4 text-sm">
              <p className="font-semibold">{s.title}</p>
              <p className="text-fg-muted text-xs">{s.organization}</p>
              <p className="mt-1 text-xs">{s.description}</p>
              <p className="text-fg-muted mt-1 text-xs">{s.usageNotes}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <form method="get" className="mb-3 flex gap-2 text-sm">
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Filter snapshots by title"
            className="border-border-strong bg-surface h-9 w-72 rounded-lg border px-3"
          />
          <button className="border-border-strong hover:bg-surface-muted h-9 rounded-lg border px-3 font-medium">
            Filter
          </button>
        </form>
        <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
          {snaps.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <Link href={`/admin/sources/${s.id}`} className="font-medium hover:underline">
                {s.title}
              </Link>
              <span className="text-fg-muted text-xs">
                {new Date(s.retrievedAt).toLocaleString("en-US")} ·{" "}
                {s.byteSize ? `${Math.round(s.byteSize / 1024)} KB` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
