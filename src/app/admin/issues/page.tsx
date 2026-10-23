import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { issueReports, lawSchools } from "@/db/schema";
import { ISSUE_CATEGORIES, ISSUE_ORIGINS, ISSUE_STATUSES } from "@/db/schema/pilot";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS } from "@/lib/issue-reports";
import { createFeedbackItem } from "@/server/actions/issues";
import { Badge, type Tone } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";

export const dynamic = "force-dynamic";
const PAGE = 30;

const STATUS_TONE: Record<string, Tone> = {
  new: "warning",
  under_review: "info",
  resolved: "success",
  duplicate: "neutral",
  rejected: "neutral",
};

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/issues");
  const sp = await searchParams;
  const status = (ISSUE_STATUSES as readonly string[]).includes(sp.status ?? "")
    ? sp.status!
    : sp.status === "all"
      ? "all"
      : "open";
  const origin = (ISSUE_ORIGINS as readonly string[]).includes(sp.origin ?? "")
    ? sp.origin!
    : undefined;
  const category = (ISSUE_CATEGORIES as readonly string[]).includes(sp.category ?? "")
    ? sp.category!
    : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const conds: SQL[] = [];
  if (status === "open") conds.push(sql`${issueReports.status} in ('new','under_review')`);
  else if (status !== "all") conds.push(eq(issueReports.status, status as "new"));
  if (origin) conds.push(eq(issueReports.origin, origin as "site_form"));
  if (category) conds.push(eq(issueReports.category, category as "other"));
  const where = conds.length ? and(...conds) : undefined;
  const db = getDb();
  const [rows, [total], tally] = await Promise.all([
    db
      .select({ r: issueReports, school: lawSchools.name, slug: lawSchools.slug })
      .from(issueReports)
      .leftJoin(lawSchools, eq(lawSchools.id, issueReports.lawSchoolId))
      .where(where)
      .orderBy(
        sql`case ${issueReports.priority} when 'high' then 0 when 'normal' then 1 else 2 end`,
        desc(issueReports.createdAt),
      )
      .limit(PAGE)
      .offset((page - 1) * PAGE),
    db.select({ n: count() }).from(issueReports).where(where),
    db.execute<{ status: string; n: number }>(
      sql`select status, count(*)::int as n from issue_reports group by 1`,
    ),
  ]);
  const n = Object.fromEntries(tally.rows.map((t) => [t.status, t.n]));
  const qs = (p: number) =>
    `/admin/issues?status=${status}${origin ? `&origin=${origin}` : ""}${category ? `&category=${category}` : ""}&page=${p}`;
  const pages = Math.max(1, Math.ceil((total?.n ?? 0) / PAGE));

  return (
    <div className="space-y-6">
      <FlashMessage sp={sp} />
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="t-h3">Issue reports and feedback</h2>
        <p className="text-fg-muted text-sm">
          {ISSUE_STATUSES.map((s) => `${ISSUE_STATUS_LABELS[s]} ${n[s] ?? 0}`).join(" · ")}
        </p>
      </div>
      <p className="text-fg-muted max-w-3xl text-sm">
        Reports never change published data. Check the official source, then correct the record
        through the{" "}
        <Link href="/admin/changes" className="link">
          review queue
        </Link>{" "}
        or a{" "}
        <Link href="/admin/overrides" className="link">
          manual override
        </Link>
        , and close the report with a note.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          Status
          <Select name="status" defaultValue={status} className="h-9 w-44">
            <option value="open">Open (new + under review)</option>
            <option value="all">All</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ISSUE_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          Origin
          <Select name="origin" defaultValue={origin ?? ""} className="h-9 w-44">
            <option value="">Any</option>
            {ISSUE_ORIGINS.map((o) => (
              <option key={o} value={o}>
                {humanize(o)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          Category
          <Select name="category" defaultValue={category ?? ""} className="h-9 w-64">
            <option value="">Any</option>
            {ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {ISSUE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </label>
        <button type="submit" className="pill-outline h-9 rounded-md px-4 font-semibold">
          Filter
        </button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="Nothing here">No reports match these filters.</EmptyState>
      ) : (
        <div className="border-border overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[760px] text-sm">
            <caption className="sr-only">Issue reports</caption>
            <thead className="bg-surface-muted text-left">
              <tr>
                <th scope="col" className="px-3 py-2">
                  #
                </th>
                <th scope="col" className="px-3 py-2">
                  Received
                </th>
                <th scope="col" className="px-3 py-2">
                  Category
                </th>
                <th scope="col" className="px-3 py-2">
                  About
                </th>
                <th scope="col" className="px-3 py-2">
                  Summary
                </th>
                <th scope="col" className="px-3 py-2">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {rows.map(({ r, school }) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-semibold">
                    <Link href={`/admin/issues/${r.number}`} className="link">
                      #{r.number}
                    </Link>
                  </td>
                  <td className="text-fg-muted px-3 py-2 whitespace-nowrap">
                    {r.createdAt.toISOString().slice(0, 10)}
                    <div className="text-xs">{humanize(r.origin)}</div>
                  </td>
                  <td className="px-3 py-2">{ISSUE_CATEGORY_LABELS[r.category]}</td>
                  <td className="px-3 py-2">
                    {school ?? <span className="text-fg-muted">Site</span>}
                    {r.field ? <div className="text-fg-muted text-xs">{r.field}</div> : null}
                  </td>
                  <td className="max-w-md px-3 py-2">
                    {r.title ? <span className="font-semibold">{r.title}: </span> : null}
                    {r.description.slice(0, 160)}
                    {r.description.length > 160 ? "…" : ""}
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={STATUS_TONE[r.status] ?? "neutral"}>
                      {ISSUE_STATUS_LABELS[r.status]}
                    </Badge>
                    {r.priority === "high" ? (
                      <Badge tone="danger" className="ml-1">
                        High
                      </Badge>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex gap-3 text-sm">
          {page > 1 ? (
            <Link className="link" href={qs(page - 1)}>
              Previous
            </Link>
          ) : null}
          <span className="text-fg-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link className="link" href={qs(page + 1)}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}

      <details className="border-border rounded-lg border p-5">
        <summary className="cursor-pointer font-semibold">
          Add an item from advisor feedback or a transcript
        </summary>
        <p className="text-fg-muted mt-2 text-sm">
          One item per actionable request. Name where it came from (meeting date, video file and
          timestamp) so it can be traced. See <code>docs/feedback-workflow.md</code>.
        </p>
        <form action={createFeedbackItem} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Origin" htmlFor="fb-origin" required>
            <Select id="fb-origin" name="origin" defaultValue="advisor_feedback">
              <option value="advisor_feedback">Advisor feedback</option>
              <option value="transcript">Video transcript</option>
              <option value="internal">Internal</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="fb-category" required>
            <Select id="fb-category" name="category" defaultValue="other">
              {ISSUE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {ISSUE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Title" htmlFor="fb-title" required className="sm:col-span-2">
            <Input id="fb-title" name="title" required minLength={3} maxLength={200} />
          </Field>
          <Field
            label="Request, in the advisor's words where possible"
            htmlFor="fb-desc"
            required
            className="sm:col-span-2"
          >
            <Textarea id="fb-desc" name="description" required rows={4} maxLength={4000} />
          </Field>
          <Field label="Feature or page" htmlFor="fb-area" hint="e.g. directory filters, /compare">
            <Input id="fb-area" name="featureArea" maxLength={120} />
          </Field>
          <Field
            label="Page path"
            htmlFor="fb-path"
            hint="Same-site path, e.g. /schools?area=tax-law"
          >
            <Input id="fb-path" name="pagePath" maxLength={500} />
          </Field>
          <Field label="Reference" htmlFor="fb-ref" hint="e.g. matt-2026-10-21.mp4 at 04:12">
            <Input id="fb-ref" name="externalRef" maxLength={300} />
          </Field>
          <Field label="School slug (optional)" htmlFor="fb-school">
            <Input id="fb-school" name="school" maxLength={120} pattern="[a-z0-9-]*" />
          </Field>
          <Field label="Priority" htmlFor="fb-priority">
            <Select id="fb-priority" name="priority" defaultValue="normal">
              <option value="high">High (before the next pilot)</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <SubmitButton pendingText="Adding…">Add item</SubmitButton>
          </div>
        </form>
      </details>
    </div>
  );
}
