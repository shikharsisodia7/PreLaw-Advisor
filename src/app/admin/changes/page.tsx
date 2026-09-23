import Link from "next/link";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { candidateChanges, lawSchools, sourceSnapshots } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { approveChange, rejectChange } from "@/server/actions/admin";
import { backWith, str } from "@/server/forms";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";

export const dynamic = "force-dynamic";
const PAGE = 25;

function show(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "object") return JSON.stringify(v, null, 1).slice(0, 1500);
  return String(v);
}

export default async function ChangesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const status = ["pending", "approved", "rejected", "auto_approved"].includes(sp.status ?? "")
    ? sp.status!
    : "pending";
  const table = sp.table && /^[a-z0-9_]+$/.test(sp.table) ? sp.table : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const db = getDb();
  const conds: SQL[] = [eq(candidateChanges.status, status as "pending")];
  if (table) conds.push(eq(candidateChanges.entityTable, table));
  const where = and(...conds);
  const [rows, [total], tables] = await Promise.all([
    db
      .select({
        c: candidateChanges,
        school: lawSchools.name,
        slug: lawSchools.slug,
        snapTitle: sourceSnapshots.title,
        snapUrl: sourceSnapshots.url,
      })
      .from(candidateChanges)
      .leftJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
      .leftJoin(sourceSnapshots, eq(sourceSnapshots.id, candidateChanges.snapshotId))
      .where(where)
      .orderBy(desc(candidateChanges.createdAt))
      .limit(PAGE)
      .offset((page - 1) * PAGE),
    db.select({ n: count() }).from(candidateChanges).where(where),
    db.execute<{ t: string; n: number }>(
      sql`select entity_table as t, count(*)::int as n from candidate_changes where status = ${status} group by 1 order by 2 desc`,
    ),
  ]);
  const self = `/admin/changes?status=${status}${table ? `&table=${table}` : ""}&page=${page}`;

  async function onApprove(fd: FormData) {
    "use server";
    backWith(
      self,
      await approveChange(str(fd, "id"), str(fd, "note")),
      "Change approved and applied.",
    );
  }
  async function onReject(fd: FormData) {
    "use server";
    backWith(self, await rejectChange(str(fd, "id"), str(fd, "note")), "Change rejected.");
  }

  return (
    <div className="space-y-5">
      <FlashMessage sp={sp} />
      <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          Status
          <Select name="status" defaultValue={status} className="h-9 w-40">
            {["pending", "approved", "rejected", "auto_approved"].map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          Record type
          <Select name="table" defaultValue={table ?? ""} className="h-9 w-64">
            <option value="">All ({tables.rows.reduce((a, b) => a + b.n, 0)})</option>
            {tables.rows.map((t) => (
              <option key={t.t} value={t.t}>
                {humanize(t.t)} ({t.n})
              </option>
            ))}
          </Select>
        </label>
        <button className="border-border-strong hover:bg-surface-muted h-9 rounded-lg border px-3 font-medium">
          Filter
        </button>
      </form>
      <p className="text-fg-muted text-sm">
        {total?.n ?? 0} {humanize(status).toLowerCase()} change(s). Approving applies the value,
        records a revision and marks the record verified by admin review.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here">No changes match these filters.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ c, school, slug, snapTitle, snapUrl }) => {
            const href = safeExternalUrl(snapUrl);
            return (
              <li key={c.id} className="border-border bg-surface rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {slug ? (
                        <Link href={`/admin/health/${slug}`} className="hover:underline">
                          {school}
                        </Link>
                      ) : (
                        "—"
                      )}{" "}
                      · {humanize(c.entityTable)} ·{" "}
                      <span className="font-mono text-sm">
                        {c.field === "__record__" ? "new record" : c.field}
                      </span>
                    </p>
                    <p className="text-fg-muted text-xs">
                      Key {JSON.stringify(c.entityKey)} · confidence {c.confidence ?? "—"} ·{" "}
                      {new Date(c.createdAt).toLocaleString("en-US")}
                    </p>
                  </div>
                  <Badge tone={c.validationPassed ? "success" : "warning"}>
                    {c.validationPassed ? "Checks passed" : "Checks failed"}
                  </Badge>
                </div>
                {c.validationErrors.length ? (
                  <ul className="text-warning mt-2 list-disc pl-5 text-xs">
                    {c.validationErrors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-fg-muted text-xs font-semibold">Current value</p>
                    <pre className="bg-danger-soft/60 mt-1 max-h-48 overflow-auto rounded-lg p-2 text-xs whitespace-pre-wrap">
                      {show(c.oldValue)}
                    </pre>
                  </div>
                  <div>
                    <p className="text-fg-muted text-xs font-semibold">Proposed value</p>
                    <pre className="bg-success-soft/60 mt-1 max-h-48 overflow-auto rounded-lg p-2 text-xs whitespace-pre-wrap">
                      {show(c.newValue)}
                    </pre>
                  </div>
                </div>
                {c.evidenceExcerpt ? (
                  <blockquote className="border-border-strong text-fg-muted mt-3 border-l-4 pl-3 text-sm">
                    &ldquo;{c.evidenceExcerpt}&rdquo;
                  </blockquote>
                ) : null}
                <p className="mt-2 text-xs">
                  Source:{" "}
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {snapTitle}
                    </a>
                  ) : (
                    (snapTitle ?? "—")
                  )}
                  {c.snapshotId ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link
                        href={`/admin/sources/${c.snapshotId}`}
                        className="text-primary hover:underline"
                      >
                        inspect snapshot
                      </Link>
                    </>
                  ) : null}
                </p>
                {c.status === "pending" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <form action={onApprove} className="flex gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <Input
                        name="note"
                        placeholder="Note (optional)"
                        className="h-9 w-56"
                        maxLength={2000}
                      />
                      <SubmitButton size="sm" pendingText="Applying…">
                        Approve &amp; apply
                      </SubmitButton>
                    </form>
                    <form action={onReject} className="flex gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <Input
                        name="note"
                        placeholder="Reason (required)"
                        className="h-9 w-56"
                        required
                        maxLength={2000}
                      />
                      <SubmitButton size="sm" variant="danger" pendingText="…">
                        Reject
                      </SubmitButton>
                    </form>
                  </div>
                ) : (
                  <p className="text-fg-muted mt-2 text-xs">
                    {c.reviewedAt
                      ? `Reviewed ${new Date(c.reviewedAt).toLocaleString("en-US")}`
                      : ""}
                    {c.reviewNote ? ` — ${c.reviewNote}` : ""}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <nav aria-label="Pagination" className="flex justify-between text-sm">
        {page > 1 ? (
          <Link
            className="text-primary hover:underline"
            href={`/admin/changes?status=${status}${table ? `&table=${table}` : ""}&page=${page - 1}`}
          >
            ← Newer
          </Link>
        ) : (
          <span />
        )}
        {(total?.n ?? 0) > page * PAGE ? (
          <Link
            className="text-primary hover:underline"
            href={`/admin/changes?status=${status}${table ? `&table=${table}` : ""}&page=${page + 1}`}
          >
            Older →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
