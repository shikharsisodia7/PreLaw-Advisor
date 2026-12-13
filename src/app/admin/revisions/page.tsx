import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/session";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import {
  cleanRevisionFilters,
  listRevisions,
  REVISION_PAGE_SIZE,
  revisionFilterOptions,
  type RevisionFilters,
} from "@/server/admin-revisions";
import {
  AdminHeader,
  FilterBar,
  FilterField,
  Pager,
  ResultCount,
} from "@/components/admin/admin-ui";
import { Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";

export const metadata: Metadata = { title: "Revision history · Admin" };
export const dynamic = "force-dynamic";

const PATH = "/admin/revisions";

function href(f: RevisionFilters, page: number): string {
  const q = new URLSearchParams();
  if (f.school) q.set("school", f.school);
  if (f.table) q.set("table", f.table);
  if (f.field) q.set("field", f.field);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${PATH}?${s}` : PATH;
}

function show(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 400);
  return String(v as string | number | boolean | bigint);
}

function AppliedBy({ by, email }: Readonly<{ by: string; email: string | null }>) {
  if (email) return <>{email}</>;
  if (by.startsWith("ingestion:"))
    return <span className="font-mono text-xs">{by.slice("ingestion:".length)} job</span>;
  return <span className="text-xs">{by}</span>;
}

/** Every applied value across schools and tables, newest first, filterable and paged. */
export default async function RevisionsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage(PATH);
  const f = cleanRevisionFilters(await searchParams);
  const db = getDb();
  const [{ rows, total, page }, options] = await Promise.all([
    listRevisions(db, f),
    revisionFilterOptions(db),
  ]);
  const tables = [...new Set(options.fields.map((o) => o.t))];
  const fields = [
    ...new Set(options.fields.filter((o) => !f.table || o.t === f.table).map((o) => o.f)),
  ].sort((a, b) => a.localeCompare(b));
  const pages = Math.max(1, Math.ceil(total / REVISION_PAGE_SIZE));
  return (
    <div className="space-y-5">
      <AdminHeader
        section="Audit"
        title="Revision history"
        description="Every value applied to a published record, across all schools and tables, newest first. The history is append-only: a revision records what a value replaced and who applied it, and is never edited."
      />
      <FilterBar reset={PATH}>
        <FilterField label="School">
          <Select name="school" defaultValue={f.school ?? ""} className="h-9 w-64 max-w-full">
            <option value="">All schools</option>
            {options.schools.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Table">
          <Select name="table" defaultValue={f.table ?? ""} className="h-9 w-60 max-w-full">
            <option value="">All tables</option>
            {tables.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Field">
          <Select name="field" defaultValue={f.field ?? ""} className="h-9 w-60 max-w-full">
            <option value="">All fields</option>
            {fields.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Select>
        </FilterField>
      </FilterBar>
      <ResultCount>
        <strong className="text-fg num">{total.toLocaleString()}</strong> revision
        {total === 1 ? "" : "s"}
        {pages > 1 ? ` · page ${page} of ${pages.toLocaleString()}` : ""}
      </ResultCount>
      {rows.length === 0 ? (
        <EmptyState title="No revisions">No revisions match these filters.</EmptyState>
      ) : (
        <DataTable caption="Revision history" captionHidden>
          <thead>
            <tr>
              <Th>Applied</Th>
              <Th>School</Th>
              <Th>Record</Th>
              <Th>Field</Th>
              <Th>Old value</Th>
              <Th>New value</Th>
              <Th>Applied by</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ r, school, slug, appliedByEmail }) => (
              <tr key={r.id} className="hover:bg-surface-muted text-sm">
                <Td className="text-fg-muted whitespace-nowrap">
                  {new Date(r.appliedAt).toLocaleString("en-US")}
                </Td>
                <Td>
                  {slug ? (
                    <Link className="link" href={`/admin/health/${slug}`}>
                      {school}
                    </Link>
                  ) : (
                    <span className="text-fg-muted">No school</span>
                  )}
                </Td>
                <Td className="text-xs">
                  {humanize(r.entityTable)}
                  <span className="text-fg-muted block font-mono break-all">{r.entityId}</span>
                </Td>
                <Td className="font-mono text-xs">{r.field}</Td>
                <Td className="text-fg-muted max-w-xs font-mono text-xs break-all">
                  {show(r.oldValue)}
                </Td>
                <Td className="max-w-xs font-mono text-xs break-all">{show(r.newValue)}</Td>
                <Td>
                  <AppliedBy by={r.appliedBy} email={appliedByEmail} />
                  {r.candidateChangeId ? (
                    <span className="text-fg-muted block text-xs">via review queue</span>
                  ) : null}
                  {r.manualOverrideId ? (
                    <span className="text-fg-muted block text-xs">manual override</span>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pager
        prev={page > 1 ? href(f, page - 1) : null}
        next={page < pages ? href(f, page + 1) : null}
      />
    </div>
  );
}
