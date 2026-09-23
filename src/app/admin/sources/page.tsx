import Link from "next/link";
import { desc, eq, ilike } from "drizzle-orm";
import { dataSources, sourceSnapshots } from "@/db/schema";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = sp.q?.slice(0, 100);
  const db = getDb();
  const [sources, snaps] = await Promise.all([
    db.select().from(dataSources),
    db
      .select({ id: sourceSnapshots.id, title: sourceSnapshots.title, url: sourceSnapshots.url, retrievedAt: sourceSnapshots.retrievedAt, byteSize: sourceSnapshots.byteSize, org: dataSources.organization, year: sourceSnapshots.effectiveYear })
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
            <li key={s.id} className="rounded-xl border border-border bg-surface p-4 text-sm">
              <p className="font-semibold">{s.title}</p>
              <p className="text-xs text-fg-muted">{s.organization}</p>
              <p className="mt-1 text-xs">{s.description}</p>
              <p className="mt-1 text-xs text-fg-muted">{s.usageNotes}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <form method="get" className="mb-3 flex gap-2 text-sm">
          <input name="q" defaultValue={q ?? ""} placeholder="Filter snapshots by title" className="h-9 w-72 rounded-lg border border-border-strong bg-surface px-3" />
          <button className="h-9 rounded-lg border border-border-strong px-3 font-medium hover:bg-surface-muted">Filter</button>
        </form>
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
          {snaps.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <Link href={`/admin/sources/${s.id}`} className="font-medium hover:underline">{s.title}</Link>
              <span className="text-xs text-fg-muted">{new Date(s.retrievedAt).toLocaleString("en-US")} · {s.byteSize ? `${Math.round(s.byteSize / 1024)} KB` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
