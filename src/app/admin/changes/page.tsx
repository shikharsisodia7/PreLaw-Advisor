import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { and, count, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import {
  candidateChanges,
  lawSchools,
  practiceAreas,
  programs,
  sourceSnapshots,
} from "@/db/schema";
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
import {
  AdminHeader,
  ExportLinks,
  FilterBar,
  FilterField,
  Pager,
  ResultCount,
} from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";
const PAGE = 25;

function show(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "object") return JSON.stringify(v, null, 1).slice(0, 1500);
  return String(v as string | number | boolean | bigint);
}

type LinkKey = Record<string, string>;

function changeSubject(
  entityTable: string,
  key: LinkKey,
  programName: Map<string, string>,
  areaName: Map<string, string>,
): string | null {
  if (entityTable === "program_practice_area_links") {
    const program = programName.get(key.programId ?? "") ?? "Program";
    const area = areaName.get(key.practiceAreaId ?? "") ?? "area";
    return `${program} → ${area}`;
  }
  if (entityTable === "programs" && key.name) {
    return `${key.name} (${humanize(key.kind ?? "program")})`;
  }
  return null;
}

function reviewedText(reviewedAt: Date | string | null, reviewNote: string | null): string {
  const when = reviewedAt ? `Reviewed ${new Date(reviewedAt).toLocaleString("en-US")}` : "";
  const note = reviewNote ? ` — ${reviewNote}` : "";
  return when + note;
}

export default async function ChangesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage("/admin/changes");
  const sp = await searchParams;
  const status = ["pending", "approved", "rejected", "auto_approved"].includes(sp.status ?? "")
    ? sp.status!
    : "pending";
  const table = sp.table && /^[a-z0-9_]+$/.test(sp.table) ? sp.table : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const school = (sp.school ?? "").slice(0, 80).trim();
  const db = getDb();
  const conds: SQL[] = [eq(candidateChanges.status, status as "pending")];
  if (table) conds.push(eq(candidateChanges.entityTable, table));
  if (school) conds.push(ilike(lawSchools.name, `%${school.replace(/[%_\\]/g, "")}%`));
  const where = and(...conds);
  const [rows, [total], tables] = await Promise.all([
    db
      .select({
        c: candidateChanges,
        school: lawSchools.name,
        slug: lawSchools.slug,
        snapTitle: sourceSnapshots.title,
        snapUrl: sourceSnapshots.url,
        retrievedAt: sourceSnapshots.retrievedAt,
        parser: sourceSnapshots.parserVersion,
      })
      .from(candidateChanges)
      .leftJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
      .leftJoin(sourceSnapshots, eq(sourceSnapshots.id, candidateChanges.snapshotId))
      .where(where)
      .orderBy(desc(candidateChanges.createdAt))
      .limit(PAGE)
      .offset((page - 1) * PAGE),
    db
      .select({ n: count() })
      .from(candidateChanges)
      .leftJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
      .where(where),
    db.execute<{ t: string; n: number }>(
      sql`select entity_table as t, count(*)::int as n from candidate_changes where status = ${status} group by 1 order by 2 desc`,
    ),
  ]);
  // Area links are keyed by ids; show the names a reviewer needs to judge them.
  const linkKeys = rows
    .filter(({ c }) => c.entityTable === "program_practice_area_links")
    .map(({ c }) => c.entityKey as Record<string, string>);
  const areaIds = [...new Set(linkKeys.map((k) => k.practiceAreaId).filter(Boolean))] as string[];
  const programIds = [...new Set(linkKeys.map((k) => k.programId).filter(Boolean))] as string[];
  const [areaRows, programRows] = await Promise.all([
    areaIds.length
      ? db
          .select({ id: practiceAreas.id, name: practiceAreas.name })
          .from(practiceAreas)
          .where(inArray(practiceAreas.id, areaIds))
      : [],
    programIds.length
      ? db
          .select({ id: programs.id, name: programs.name, kind: programs.kind })
          .from(programs)
          .where(inArray(programs.id, programIds))
      : [],
  ]);
  const areaName = new Map<string, string>(areaRows.map((a) => [a.id, a.name]));
  const programName = new Map<string, string>(
    programRows.map((p) => [p.id, `${p.name} (${humanize(p.kind)})`]),
  );
  const tableQs = table ? `&table=${table}` : "";
  const schoolQs = school ? `&school=${encodeURIComponent(school)}` : "";
  const qs = `status=${status}${tableQs}${schoolQs}`;
  const self = `/admin/changes?${qs}&page=${page}`;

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
      <AdminHeader
        section="Review"
        title="Review queue"
        description="Candidate changes from ingestion and crawling. Nothing here is published until you approve it; rejecting leaves the published value unchanged."
        actions={
          <ExportLinks
            dataset="changes"
            status={status}
            label={`Export all ${humanize(status).toLowerCase()}`}
          />
        }
      />
      <FlashMessage sp={sp} />
      <FilterBar reset="/admin/changes">
        <FilterField label="Status">
          <Select name="status" defaultValue={status} className="h-9 w-40">
            {["pending", "approved", "rejected", "auto_approved"].map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Record type">
          <Select name="table" defaultValue={table ?? ""} className="h-9 w-64 max-w-full">
            <option value="">All ({tables.rows.reduce((a, b) => a + b.n, 0)})</option>
            {tables.rows.map((t) => (
              <option key={t.t} value={t.t}>
                {humanize(t.t)} ({t.n})
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="School">
          <Input
            name="school"
            defaultValue={school}
            placeholder="Name contains…"
            className="h-9 w-56 max-w-full"
          />
        </FilterField>
      </FilterBar>
      <ResultCount>
        <strong className="text-fg num">{(total?.n ?? 0).toLocaleString()}</strong>{" "}
        {humanize(status).toLowerCase()} change(s). Approving applies the value, records a revision
        and marks the record verified by admin review.
      </ResultCount>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here">No changes match these filters.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ c, school, slug, snapTitle, snapUrl, retrievedAt, parser }) => {
            const href = safeExternalUrl(snapUrl);
            const key = c.entityKey as LinkKey;
            const subject = changeSubject(c.entityTable, key, programName, areaName);
            return (
              <li key={c.id} className="border-border rounded-lg border px-4 py-4 sm:px-5">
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
                    {subject ? <p className="mt-0.5 text-lg font-semibold">{subject}</p> : null}
                    <dl className="text-fg-muted mt-1 grid gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="inline">Retrieved: </dt>
                        <dd className="inline">
                          {retrievedAt ? new Date(retrievedAt).toLocaleString("en-US") : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline">Parser: </dt>
                        <dd className="inline">{parser ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="inline">Confidence: </dt>
                        <dd className="inline">{c.confidence ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="inline">Queued: </dt>
                        <dd className="inline">{new Date(c.createdAt).toLocaleString("en-US")}</dd>
                      </div>
                    </dl>
                    <details className="text-fg-muted mt-1 text-xs">
                      <summary className="cursor-pointer">Record key</summary>
                      <code className="break-all">{JSON.stringify(c.entityKey)}</code>
                    </details>
                  </div>
                  <Badge tone={c.validationPassed ? "success" : "warning"}>
                    {c.validationPassed ? "Checks passed" : "Checks failed"}
                  </Badge>
                </div>
                {c.validationErrors.length ? (
                  <p className="t-eyebrow text-fg-muted mt-3">Reason for review</p>
                ) : null}
                {c.validationErrors.length ? (
                  <ul className="text-warning mt-1 list-disc pl-5 text-xs">
                    {c.validationErrors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-fg-muted text-xs font-semibold">Current value</p>
                    <pre
                      tabIndex={0}
                      aria-label="Current value"
                      className="bg-danger-soft/60 focus-visible:ring-primary relative mt-1 max-h-48 overflow-auto rounded-lg p-2 text-xs break-words whitespace-pre-wrap focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {show(c.oldValue)}
                    </pre>
                  </div>
                  <div>
                    <p className="text-fg-muted text-xs font-semibold">Proposed value</p>
                    <pre
                      tabIndex={0}
                      aria-label="Proposed value"
                      className="bg-success-soft/60 focus-visible:ring-primary relative mt-1 max-h-48 overflow-auto rounded-lg p-2 text-xs break-words whitespace-pre-wrap focus-visible:ring-2 focus-visible:outline-none"
                    >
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
                    <a href={href} target="_blank" rel="noopener noreferrer" className="link">
                      {snapTitle}
                    </a>
                  ) : (
                    (snapTitle ?? "—")
                  )}
                  {c.snapshotId ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link href={`/admin/sources/${c.snapshotId}`} className="link">
                        inspect snapshot
                      </Link>
                    </>
                  ) : null}
                </p>
                {c.status === "pending" ? (
                  <div className="border-border mt-4 flex flex-wrap gap-x-6 gap-y-3 border-t pt-4">
                    <form action={onApprove} className="flex w-full items-center gap-2 sm:w-auto">
                      <input type="hidden" name="id" value={c.id} />
                      <Input
                        name="note"
                        placeholder="Note (optional)"
                        aria-label="Approval note (optional)"
                        className="min-w-0 flex-1 sm:w-60 sm:flex-none"
                        maxLength={2000}
                      />
                      <SubmitButton size="sm" pendingText="Applying…">
                        Approve &amp; apply
                      </SubmitButton>
                    </form>
                    <form action={onReject} className="flex w-full items-center gap-2 sm:w-auto">
                      <input type="hidden" name="id" value={c.id} />
                      <Input
                        name="note"
                        placeholder="Reason (required)"
                        aria-label="Reason for rejecting (required)"
                        className="min-w-0 flex-1 sm:w-60 sm:flex-none"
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
                    {reviewedText(c.reviewedAt, c.reviewNote)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pager
        prev={page > 1 ? `/admin/changes?${qs}&page=${page - 1}` : null}
        next={(total?.n ?? 0) > page * PAGE ? `/admin/changes?${qs}&page=${page + 1}` : null}
      />
    </div>
  );
}
