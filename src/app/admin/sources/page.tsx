import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { desc, ilike, max } from "drizzle-orm";
import { dataSources, sourceSnapshots } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { DataTable, Td, Th } from "@/components/ui/table";
import { authorityLabel, FRESHNESS_LABELS, sourceFreshness } from "@/lib/data-registry";

export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = {
  api: "API",
  download: "Official download",
  crawl: "Polite crawl",
  browser: "Browser retrieval",
  manual: "Entered by hand",
};
const ACCESS: Record<string, string> = {
  allowed: "Allowed",
  disallowed: "Not allowed",
  unknown: "Not confirmed",
};

export default async function SourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/sources");
  const sp = await searchParams;
  const q = sp.q?.slice(0, 100);
  const db = getDb();
  const [sources, last, snaps] = await Promise.all([
    db.select().from(dataSources).orderBy(dataSources.authorityLevel, dataSources.title),
    db
      .select({ id: sourceSnapshots.dataSourceId, at: max(sourceSnapshots.retrievedAt) })
      .from(sourceSnapshots)
      .groupBy(sourceSnapshots.dataSourceId),
    db
      .select({
        id: sourceSnapshots.id,
        title: sourceSnapshots.title,
        retrievedAt: sourceSnapshots.retrievedAt,
        byteSize: sourceSnapshots.byteSize,
      })
      .from(sourceSnapshots)
      .where(q ? ilike(sourceSnapshots.title, `%${q.replace(/[%_\\]/g, "\\$&")}%`) : undefined)
      .orderBy(desc(sourceSnapshots.retrievedAt))
      .limit(100),
  ]);
  const lastBy = new Map(last.map((r) => [r.id, r.at ? new Date(r.at) : null]));
  return (
    <div className="space-y-10">
      <section aria-labelledby="registry">
        <h2 id="registry" className="t-h3">
          Source registry
        </h2>
        <p className="text-fg-muted mt-1 max-w-3xl text-sm">
          Sources are ordered by authority. A value from a lower-authority source never replaces one
          from a higher-authority source automatically; it goes to the review queue. A source whose
          automated access is not allowed or not confirmed is only entered by hand.
        </p>
        {sources.length === 0 ? (
          <p className="text-fg-muted mt-4">
            No sources registered yet. Run any <code>npm run data:*</code> job.
          </p>
        ) : (
          <DataTable caption="Registered data sources" captionHidden className="mt-4">
            <thead>
              <tr>
                <Th>Source</Th>
                <Th>Authority</Th>
                <Th>Retrieval</Th>
                <Th>Automated access</Th>
                <Th>Last retrieved</Th>
                <Th>Freshness</Th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => {
                const at = lastBy.get(s.id) ?? null;
                const f = sourceFreshness(at, s.verificationFrequencyDays);
                return (
                  <tr key={s.id}>
                    <Td>
                      <a
                        href={s.homepageUrl}
                        className="link font-semibold"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {s.title}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                      <div className="text-fg-muted text-xs">{s.organization}</div>
                      {s.dataCategories.length ? (
                        <div className="text-fg-muted text-xs">{s.dataCategories.join(", ")}</div>
                      ) : null}
                      {s.termsNote ? <div className="mt-1 text-xs">{s.termsNote}</div> : null}
                    </Td>
                    <Td>
                      {s.authorityLevel} · {authorityLabel(s.authorityLevel)}
                    </Td>
                    <Td>{METHOD[s.retrievalMethod] ?? s.retrievalMethod}</Td>
                    <Td>{ACCESS[s.automatedAccess] ?? s.automatedAccess}</Td>
                    <Td>{at ? at.toLocaleDateString("en-US") : "Never"}</Td>
                    <Td>
                      {FRESHNESS_LABELS[f.state]}
                      {s.verificationFrequencyDays ? (
                        <div className="text-fg-muted text-xs">
                          every {s.verificationFrequencyDays} days
                        </div>
                      ) : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </section>
      <section aria-labelledby="snapshots">
        <h2 id="snapshots" className="t-h3">
          Retrieved snapshots
        </h2>
        <form method="get" className="mt-3 mb-3 flex flex-wrap gap-2 text-sm">
          <label htmlFor="snap-q" className="sr-only">
            Filter snapshots by title
          </label>
          <input
            id="snap-q"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Filter snapshots by title"
            className="border-border-strong bg-surface h-9 w-72 max-w-full rounded-md border px-3"
          />
          <button className="border-border-strong hover:bg-surface-muted h-9 rounded-md border px-3 font-medium">
            Filter
          </button>
        </form>
        {snaps.length === 0 ? (
          <p className="text-fg-muted">No snapshots{q ? " match that filter" : " yet"}.</p>
        ) : (
          <ul className="divide-border border-border bg-surface divide-y rounded-md border text-sm">
            {snaps.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
              >
                <Link href={`/admin/sources/${s.id}`} className="font-medium hover:underline">
                  {s.title}
                </Link>
                <span className="text-fg-muted text-xs">
                  {new Date(s.retrievedAt).toLocaleString("en-US")}
                  {s.byteSize ? ` · ${Math.round(s.byteSize / 1024)} KB` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
