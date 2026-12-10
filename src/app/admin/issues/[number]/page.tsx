import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import {
  adminAuditLog,
  authUser,
  candidateChanges,
  intakeDocuments,
  issueReports,
  lawSchools,
  legalOpportunities,
} from "@/db/schema";
import { ISSUE_STATUSES } from "@/db/schema/pilot";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS } from "@/lib/issue-reports";
import { updateIssueReport } from "@/server/actions/issues";
import { safeExternalUrl } from "@/components/data/source";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { Badge } from "@/components/ui/badge";
import { AdminHeader, ISSUE_STATUS_TONE as STATUS_TONE } from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ number: string }>;

export default async function IssueDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { number } = await params;
  await requireAdminPage(`/admin/issues/${number}`);
  const sp = await searchParams;
  if (!/^\d{1,9}$/.test(number)) notFound();
  const db = getDb();
  const [row] = await db
    .select({
      r: issueReports,
      school: lawSchools.name,
      slug: lawSchools.slug,
      reporter: authUser.email,
    })
    .from(issueReports)
    .leftJoin(lawSchools, eq(lawSchools.id, issueReports.lawSchoolId))
    .leftJoin(authUser, eq(authUser.id, issueReports.reporterUserId))
    .where(eq(issueReports.number, Number(number)))
    .limit(1);
  if (!row) notFound();
  const { r } = row;
  const [history, dup, linked, docs, related, opportunity] = await Promise.all([
    db
      .select({ a: adminAuditLog, who: authUser.email })
      .from(adminAuditLog)
      .leftJoin(authUser, eq(authUser.id, adminAuditLog.adminId))
      .where(and(eq(adminAuditLog.entityTable, "issue_reports"), eq(adminAuditLog.entityId, r.id)))
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(50),
    r.duplicateOfId
      ? db
          .select({ number: issueReports.number })
          .from(issueReports)
          .where(eq(issueReports.id, r.duplicateOfId))
          .limit(1)
      : [],
    r.linkedCandidateChangeId
      ? db
          .select({
            id: candidateChanges.id,
            table: candidateChanges.entityTable,
            field: candidateChanges.field,
            status: candidateChanges.status,
          })
          .from(candidateChanges)
          .where(eq(candidateChanges.id, r.linkedCandidateChangeId))
          .limit(1)
      : [],
    db.select().from(intakeDocuments).where(eq(intakeDocuments.issueReportId, r.id)),
    r.lawSchoolId
      ? db
          .select({
            number: issueReports.number,
            status: issueReports.status,
            category: issueReports.category,
          })
          .from(issueReports)
          .where(eq(issueReports.lawSchoolId, r.lawSchoolId))
          .orderBy(desc(issueReports.createdAt))
          .limit(10)
      : [],
    r.opportunityId
      ? db
          .select({
            id: legalOpportunities.id,
            slug: legalOpportunities.slug,
            title: legalOpportunities.title,
            organization: legalOpportunities.organization,
            publicationStatus: legalOpportunities.publicationStatus,
          })
          .from(legalOpportunities)
          .where(eq(legalOpportunities.id, r.opportunityId))
          .limit(1)
      : [],
  ]);
  const opp = opportunity[0] ?? null;
  const source = r.sourceUrl ? safeExternalUrl(r.sourceUrl) : null;
  const page = r.pagePath && r.pagePath.startsWith("/") ? r.pagePath : null;

  return (
    <div className="space-y-6">
      <AdminHeader
        section={`Review · Issue report #${r.number}`}
        title={`#${r.number} ${r.title ?? ISSUE_CATEGORY_LABELS[r.category]}`}
        back={{ href: "/admin/issues", label: "All reports" }}
        actions={
          <span className="flex flex-wrap gap-1.5">
            <Badge tone={STATUS_TONE[r.status] ?? "neutral"}>{ISSUE_STATUS_LABELS[r.status]}</Badge>
            {r.priority === "high" ? <Badge tone="danger">High priority</Badge> : null}
          </span>
        }
      />
      <FlashMessage sp={sp} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="issue-h" className="min-w-0 space-y-5">
          <h2 id="issue-h" className="t-h3 border-border border-b pb-2.5">
            Report
          </h2>
          <dl className="divide-border divide-y text-sm">
            {[
              ["Status", ISSUE_STATUS_LABELS[r.status]],
              ["Category", ISSUE_CATEGORY_LABELS[r.category]],
              ["Origin", humanize(r.origin)],
              ["Received", r.createdAt.toISOString().replace("T", " ").slice(0, 16) + " UTC"],
              [
                "School",
                row.slug ? (
                  <span className="flex flex-wrap gap-x-4">
                    <Link className="link" href={`/schools/${row.slug}`}>
                      {row.school}
                    </Link>
                    <Link className="link" href={`/admin/health/${row.slug}`}>
                      Data health
                    </Link>
                    <Link
                      className="link"
                      href={`/admin/changes?status=pending&school=${encodeURIComponent(row.school ?? "")}`}
                    >
                      Pending review items
                    </Link>
                  </span>
                ) : (
                  "Not about one school"
                ),
              ],
              ...(opp
                ? [
                    [
                      "Experience Finder listing",
                      <span key="opp" className="flex flex-wrap gap-x-4">
                        <Link className="link" href={`/admin/opportunities/${opp.id}`}>
                          {opp.organization}: {opp.title}
                        </Link>
                        {opp.publicationStatus === "published" ? (
                          <Link className="link" href={`/experience/${opp.slug}`}>
                            Public page
                          </Link>
                        ) : (
                          <span className="text-fg-muted">Not published</span>
                        )}
                      </span>,
                    ],
                  ]
                : []),
              ["Section / field", r.field ?? "Not given"],
              [
                "Page",
                page ? (
                  <Link className="link break-all" href={page}>
                    {page}
                  </Link>
                ) : (
                  "Not given"
                ),
              ],
              [
                "Source offered by reporter",
                source ? (
                  <a
                    className="link break-all"
                    href={source}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                  >
                    {r.sourceUrl}
                  </a>
                ) : (
                  (r.sourceUrl ?? "None")
                ),
              ],
              ["Reference", r.externalRef ?? "None"],
              ["Feature area", r.featureArea ?? "None"],
              ["Reporter", row.reporter ? `Signed-in account (${row.reporter})` : "Anonymous"],
            ].map(([k, v], i) => (
              <div key={i} className="grid gap-1 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <dt className="text-fg-muted">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h3 className="mb-2 font-semibold">Description</h3>
            <p className="bg-surface-muted rounded-md p-4 text-sm whitespace-pre-wrap">
              {r.description}
            </p>
          </div>
          {r.resolutionNote ? (
            <div>
              <h3 className="mb-2 font-semibold">Resolution note</h3>
              <p className="text-sm whitespace-pre-wrap">{r.resolutionNote}</p>
            </div>
          ) : null}
          {dup[0] ? (
            <p className="text-sm">
              Duplicate of{" "}
              <Link className="link" href={`/admin/issues/${dup[0].number}`}>
                #{dup[0].number}
              </Link>
            </p>
          ) : null}
          {linked[0] ? (
            <p className="text-sm">
              Linked review item: {humanize(linked[0].table)} · {linked[0].field} ·{" "}
              {humanize(linked[0].status)} (<code>{linked[0].id}</code>)
            </p>
          ) : null}
          {docs.length ? (
            <div>
              <h3 className="mb-2 font-semibold">Intake documents</h3>
              <ul className="list-disc pl-5 text-sm">
                {docs.map((d) => (
                  <li key={d.id}>
                    {d.fileName} ({humanize(d.status)}, sha256 {d.sha256.slice(0, 12)}…)
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {related.length > 1 ? (
            <div>
              <h3 className="mb-2 font-semibold">Other reports about this school</h3>
              <ul className="flex flex-wrap gap-3 text-sm">
                {related
                  .filter((x) => x.number !== r.number)
                  .map((x) => (
                    <li key={x.number}>
                      <Link className="link" href={`/admin/issues/${x.number}`}>
                        #{x.number}
                      </Link>{" "}
                      <span className="text-fg-muted">{ISSUE_STATUS_LABELS[x.status]}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section
          aria-labelledby="update-h"
          className="border-border bg-surface-muted h-fit space-y-4 rounded-lg border px-5 py-5 lg:sticky lg:top-44"
        >
          <h2 id="update-h" className="t-h3">
            Review
          </h2>
          <p className="text-fg-muted text-sm">
            Closing as resolved, duplicate or rejected needs a note. Correct published data only
            through the review queue or a manual override, both of which require the official
            source.
          </p>
          <form action={updateIssueReport} className="space-y-4">
            <input type="hidden" name="id" value={r.id} />
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={r.status}>
                {ISSUE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ISSUE_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" name="priority" defaultValue={r.priority}>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field
              label="Resolution note"
              htmlFor="resolutionNote"
              hint="What you checked, on which official page, and what changed."
            >
              <Textarea
                id="resolutionNote"
                name="resolutionNote"
                rows={4}
                maxLength={2000}
                defaultValue={r.resolutionNote ?? ""}
              />
            </Field>
            <Field label="Duplicate of report #" htmlFor="duplicateOf">
              <Input
                id="duplicateOf"
                name="duplicateOf"
                inputMode="numeric"
                pattern="\d*"
                defaultValue={dup[0]?.number ?? ""}
              />
            </Field>
            <Field
              label="Linked review item id"
              htmlFor="linkedCandidateChangeId"
              hint="The candidate change that carries the correction, if any."
            >
              <Input
                id="linkedCandidateChangeId"
                name="linkedCandidateChangeId"
                defaultValue={r.linkedCandidateChangeId ?? ""}
              />
            </Field>
            <Field
              label="Linked record or source"
              htmlFor="linkedRecord"
              hint="e.g. admissions_statistics 2025, or the official URL checked"
            >
              <Input
                id="linkedRecord"
                name="linkedRecord"
                maxLength={500}
                defaultValue={r.linkedRecord ?? ""}
              />
            </Field>
            <Field label="Feature area" htmlFor="featureArea">
              <Input
                id="featureArea"
                name="featureArea"
                maxLength={120}
                defaultValue={r.featureArea ?? ""}
              />
            </Field>
            <SubmitButton>Save</SubmitButton>
          </form>
          {history.length ? (
            <div className="border-border border-t pt-4">
              <h3 className="mb-2 text-sm font-semibold">History</h3>
              <ol className="text-fg-muted space-y-1.5 text-xs">
                {history.map(({ a, who }) => {
                  const d = a.details as { to?: { status?: string }; note?: string };
                  return (
                    <li key={a.id}>
                      {a.createdAt.toISOString().slice(0, 16).replace("T", " ")} · {who ?? "admin"}{" "}
                      · {humanize(a.action.replace("issue_report.", ""))}
                      {d.to?.status ? ` → ${humanize(d.to.status)}` : ""}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
