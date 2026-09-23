import { allSourcesForSchool } from "@/server/school";
import { safeExternalUrl } from "@/components/data/source";
import { EmptyState } from "@/components/ui/states";
import { Note, SectionHeading, type TabProps } from "./shared";

export async function SourcesTab({ school }: TabProps) {
  const rows = await allSourcesForSchool(school.id);
  const fmt = (d: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(d));
  return (
    <section aria-labelledby="src-h">
      <SectionHeading id="src-h">Every source behind this page</SectionHeading>
      {rows.length === 0 ? (
        <EmptyState title="No sources recorded" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">Source documents used for {school.name}</caption>
            <thead className="bg-surface-muted text-left text-xs text-fg-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5">Document</th>
                <th scope="col" className="px-3 py-2.5">Organization</th>
                <th scope="col" className="px-3 py-2.5">Covers</th>
                <th scope="col" className="px-3 py-2.5">Used for</th>
                <th scope="col" className="px-4 py-2.5">Retrieved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const href = safeExternalUrl(r.url);
                return (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-2.5">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        r.title
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-fg-muted">{r.organization}</td>
                    <td className="px-3 py-2.5 text-fg-muted">{r.effective_cycle ?? r.effective_year ?? "—"}</td>
                    <td className="px-3 py-2.5 text-fg-muted">{r.tables}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-fg-muted">{fmt(r.retrieved_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Note>
        PreLaw Advisor stores each retrieved document with its retrieval time and a content hash. Values are imported from these official documents and
        pass automated consistency checks before they are shown. PreLaw Advisor is independent and not affiliated with the ABA, LSAC or any law school.
      </Note>
    </section>
  );
}
