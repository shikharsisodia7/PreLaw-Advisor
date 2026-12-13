import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { issueReports, lawSchools } from "@/db/schema";
import { ISSUE_CATEGORIES, ISSUE_ORIGINS, ISSUE_STATUSES } from "@/db/schema/pilot";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS } from "@/lib/issue-reports";
import { createFeedbackItem } from "@/server/actions/issues";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import {
  AdminHeader,
  FilterBar,
  ExportLinks,
  FilterField,
  ISSUE_STATUS_TONE as STATUS_TONE,
} from "@/components/admin/admin-ui";
import { buttonClass } from "@/components/ui/button";
import { DataTable, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";
const PAGE = 30;

function pickStatus(raw: string | undefined): string {
  if ((ISSUE_STATUSES as readonly string[]).includes(raw ?? "")) return raw!;
  return raw === "all" ? "all" : "open";
}

function pickOneOf(allowed: readonly string[], raw: string | undefined): string | undefined {
  return allowed.includes(raw ?? "") ? raw! : undefined;
}

export default async function IssuesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage("/admin/issues");
  const sp = await searchParams;
  const status = pickStatus(sp.status);
  const origin = pickOneOf(ISSUE_ORIGINS, sp.origin);
  const category = pickOneOf(ISSUE_CATEGORIES, sp.category);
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
  const originQs = origin ? `&origin=${origin}` : "";
  const categoryQs = category ? `&category=${category}` : "";
  const qs = (p: number) => `/admin/issues?status=${status}${originQs}${categoryQs}&page=${p}`;
  const pages = Math.max(1, Math.ceil((total?.n ?? 0) / PAGE));

  return (
    <div className="space-y-6">
      <AdminHeader
        section="Review"
        title="Issue reports and feedback"
        description={
          <>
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
          </>
        }
        actions={
          <ExportLinks
            dataset="issues"
            status={status === "all" ? undefined : status}
            label="Export these reports"
          />
        }
      />
      <FlashMessage sp={sp} />
      <ul className="flex flex-wrap gap-2 text-sm" aria-label="Reports by status">
        {ISSUE_STATUSES.map((s) => (
          <li key={s}>
            <Badge tone={STATUS_TONE[s] ?? "neutral"}>
              {ISSUE_STATUS_LABELS[s]} <span className="num">{n[s] ?? 0}</span>
            </Badge>
          </li>
        ))}
      </ul>
      <FilterBar reset="/admin/issues">
        <FilterField label="Status">
          <Select name="status" defaultValue={status} className="h-9 w-52 max-w-full">
            <option value="open">Open (new + under review)</option>
            <option value="all">All</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ISSUE_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Origin">
          <Select name="origin" defaultValue={origin ?? ""} className="h-9 w-44 max-w-full">
            <option value="">Any</option>
            {ISSUE_ORIGINS.map((o) => (
              <option key={o} value={o}>
                {humanize(o)}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Category">
          <Select name="category" defaultValue={category ?? ""} className="h-9 w-64 max-w-full">
            <option value="">Any</option>
            {ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {ISSUE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </FilterField>
      </FilterBar>

      {rows.length === 0 ? (
        <EmptyState title="Nothing here">No reports match these filters.</EmptyState>
      ) : (
        <DataTable caption="Issue reports" captionHidden>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Received</Th>
              <Th>Category</Th>
              <Th>About</Th>
              <Th>Summary</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ r, school }) => (
              <tr key={r.id} className="hover:bg-surface-muted">
                <Td className="font-semibold">
                  <Link href={`/admin/issues/${r.number}`} className="link">
                    #{r.number}
                  </Link>
                </Td>
                <Td className="text-fg-muted whitespace-nowrap">
                  {r.createdAt.toISOString().slice(0, 10)}
                  <div className="text-xs">{humanize(r.origin)}</div>
                </Td>
                <Td>{ISSUE_CATEGORY_LABELS[r.category]}</Td>
                <Td>
                  {school ?? <span className="text-fg-muted">Site</span>}
                  {r.field ? <div className="text-fg-muted text-xs">{r.field}</div> : null}
                </Td>
                <Td className="max-w-md">
                  {r.title ? <span className="font-semibold">{r.title}: </span> : null}
                  {r.description.slice(0, 160)}
                  {r.description.length > 160 ? "…" : ""}
                </Td>
                <Td>
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={STATUS_TONE[r.status] ?? "neutral"}>
                      {ISSUE_STATUS_LABELS[r.status]}
                    </Badge>
                    {r.priority === "high" ? <Badge tone="danger">High</Badge> : null}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {page > 1 ? (
            <Link className={buttonClass("secondary", "sm")} href={qs(page - 1)}>
              Previous
            </Link>
          ) : null}
          <span className="text-fg-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link className={buttonClass("secondary", "sm")} href={qs(page + 1)}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}

      <details className="border-border bg-surface-muted rounded-lg border px-5 py-4">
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
