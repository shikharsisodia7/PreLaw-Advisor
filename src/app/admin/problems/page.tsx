import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/session";
import { getDb } from "@/lib/db/client";
import {
  isProblemKind,
  listProblems,
  PROBLEM_KINDS,
  PROBLEM_LABELS,
  PROBLEM_PAGE_SIZE,
  problemCounts,
  type ProblemKind,
} from "@/server/admin-problems";
import { safeExternalUrl } from "@/components/data/source";
import {
  AdminHeader,
  FilterBar,
  FilterField,
  Pager,
  ResultCount,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";

export const metadata: Metadata = { title: "Pipeline problems · Admin" };
export const dynamic = "force-dynamic";

const PATH = "/admin/problems";

function href(kind: ProblemKind | null, page: number): string {
  const q = new URLSearchParams();
  if (kind) q.set("kind", kind);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${PATH}?${s}` : PATH;
}

/**
 * Broken source links, parser failures and ABA schema changes from the latest runs, one row per
 * error with its school, URL, message and run. The overview counts link here with the same
 * conditions, so the numbers match.
 */
export default async function ProblemsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage(PATH);
  const sp = await searchParams;
  const kind = isProblemKind(sp.kind) ? sp.kind : null;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const db = getDb();
  const [counts, { rows, total }] = await Promise.all([
    problemCounts(db),
    listProblems(db, kind, page),
  ]);
  const all = PROBLEM_KINDS.reduce((a, k) => a + counts[k], 0);
  const pages = Math.max(1, Math.ceil(total / PROBLEM_PAGE_SIZE));
  return (
    <div className="space-y-5">
      <AdminHeader
        section="Data health"
        title="Pipeline problems"
        description="Broken source links from the latest link check, and unresolved parser failures and ABA schema changes from the latest run of each job. A blocked or unreachable link is not listed as broken: it could not be checked."
      />
      <FilterBar reset={PATH}>
        <FilterField label="Kind">
          <Select name="kind" defaultValue={kind ?? ""} className="h-9 w-64 max-w-full">
            <option value="">All kinds ({all})</option>
            {PROBLEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {PROBLEM_LABELS[k]} ({counts[k]})
              </option>
            ))}
          </Select>
        </FilterField>
      </FilterBar>
      <ResultCount>
        <strong className="text-fg num">{total.toLocaleString()}</strong>{" "}
        {kind ? PROBLEM_LABELS[kind].toLowerCase() : "problem"}
        {total === 1 ? "" : "s"}
        {pages > 1 ? ` · page ${page} of ${pages}` : ""}
      </ResultCount>
      {rows.length === 0 ? (
        <EmptyState title="No open problems">
          {kind
            ? `The latest runs recorded no ${PROBLEM_LABELS[kind].toLowerCase()}s.`
            : "The latest runs recorded no broken links, parser failures or schema changes."}
        </EmptyState>
      ) : (
        <DataTable caption="Pipeline problems" captionHidden>
          <thead>
            <tr>
              <Th>Kind</Th>
              <Th>School</Th>
              <Th>URL</Th>
              <Th>Message</Th>
              <Th>Run</Th>
              <Th>Date</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const url = safeExternalUrl(r.sourceUrl);
              return (
                <tr key={r.id} className="hover:bg-surface-muted text-sm">
                  <Td>
                    <Badge tone={r.kind === "broken_link" ? "warning" : "danger"}>
                      {PROBLEM_LABELS[r.kind]}
                    </Badge>
                  </Td>
                  <Td>
                    {r.slug ? (
                      <Link className="link" href={`/admin/health/${r.slug}`}>
                        {r.school}
                      </Link>
                    ) : (
                      <span className="text-fg-muted">No school</span>
                    )}
                  </Td>
                  <Td className="max-w-xs text-xs break-all">
                    {url ? (
                      <a className="link" href={url} rel="noopener noreferrer" target="_blank">
                        {url}
                      </a>
                    ) : (
                      <span className="text-fg-muted">No URL recorded</span>
                    )}
                    {r.httpStatus ? (
                      <span className="text-fg-muted block">HTTP {r.httpStatus}</span>
                    ) : null}
                  </Td>
                  <Td className="max-w-md">
                    {r.message}
                    <span className="text-fg-muted block font-mono text-xs">
                      {r.stage}/{r.code}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Link className="link" href={`/admin/runs?run=${r.runId}`}>
                      {r.job}
                    </Link>
                    <span className="text-fg-muted block text-xs">
                      {new Date(r.runStartedAt).toLocaleDateString("en-US")}
                    </span>
                  </Td>
                  <Td className="text-fg-muted whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleString("en-US")}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
      <Pager
        prev={page > 1 ? href(kind, page - 1) : null}
        next={page < pages ? href(kind, page + 1) : null}
      />
    </div>
  );
}
