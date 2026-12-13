import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import {
  candidateChanges,
  crawlTargets,
  ingestionErrors,
  issueReports,
  manualOverrides,
  recordRevisions,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import {
  buildCoverageReport,
  COVERAGE_DIMENSIONS,
  DIMENSION_LABELS,
  type CoverageEvidence,
} from "@/ingest/coverage";
import { safeExternalUrl } from "@/components/data/source";
import { COVERAGE_STATE_LABELS, isResolved } from "@/ingest/coverage-states";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS } from "@/lib/issue-reports";
import { getSchoolBySlug } from "@/server/school";
import { JobRequestForm } from "@/components/admin/job-request-form";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { AdminHeader } from "@/components/admin/admin-ui";
import { FlashMessage } from "@/components/ui/flash";

export const dynamic = "force-dynamic";

function coverageTone(st: string): "success" | "info" | "danger" {
  if (st === "verified_present") return "success";
  const resolved = isResolved(st === "unresolved" ? null : st);
  return resolved ? "info" : "danger";
}

function CoverageEvidenceLine({ ev }: Readonly<{ ev: CoverageEvidence | undefined }>) {
  if (!ev) return null;
  const href = safeExternalUrl(ev.sourceUrl);
  return (
    <span className="text-fg-muted block text-xs">
      Determined {ev.determinedAt.slice(0, 10)} by {ev.determinedBy}
      {href ? (
        <>
          {" · "}
          <a className="link break-all" href={href} rel="noopener noreferrer" target="_blank">
            source
          </a>
        </>
      ) : null}
      {ev.snapshotId ? (
        <>
          {" · "}
          <Link className="link" href={`/admin/sources/${ev.snapshotId}`}>
            snapshot
          </Link>
        </>
      ) : null}
    </span>
  );
}

function changeStatusTone(status: string): "warning" | "danger" | "success" {
  if (status === "pending") return "warning";
  if (status === "rejected") return "danger";
  return "success";
}

export default async function SchoolHealth({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { slug } = await params;
  const sp = await searchParams;
  await requireAdminPage(`/admin/health/${slug}`);
  const school = await getSchoolBySlug(slug);
  if (!school) notFound();
  const db = getDb();
  const [report, pending, errors, overrides, revisions, targets, reports] = await Promise.all([
    buildCoverageReport(db),
    db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.lawSchoolId, school.id))
      .orderBy(desc(candidateChanges.createdAt))
      .limit(30),
    db
      .select()
      .from(ingestionErrors)
      .where(eq(ingestionErrors.lawSchoolId, school.id))
      .orderBy(desc(ingestionErrors.createdAt))
      .limit(30),
    db
      .select()
      .from(manualOverrides)
      .where(eq(manualOverrides.lawSchoolId, school.id))
      .orderBy(desc(manualOverrides.createdAt)),
    db
      .select()
      .from(recordRevisions)
      .where(eq(recordRevisions.lawSchoolId, school.id))
      .orderBy(desc(recordRevisions.appliedAt))
      .limit(30),
    db.select().from(crawlTargets).where(eq(crawlTargets.lawSchoolId, school.id)),
    db
      .select({
        number: issueReports.number,
        category: issueReports.category,
        status: issueReports.status,
      })
      .from(issueReports)
      .where(eq(issueReports.lawSchoolId, school.id))
      .orderBy(desc(issueReports.createdAt))
      .limit(20),
  ]);
  const cov = report.schools.find((s) => s.slug === slug);
  return (
    <div className="space-y-6">
      <AdminHeader
        section="Data health · School"
        title={school.name}
        description="Coverage, crawl targets, review items, errors, overrides and revisions for one school."
        back={{ href: "/admin/health", label: "Coverage" }}
        actions={
          <Link href={`/schools/${slug}`} className="link text-sm">
            Public page
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      <Panel id="coverage" title="Coverage">
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {COVERAGE_DIMENSIONS.map((d) => (
            <li key={d} className="flex items-center gap-2">
              {(() => {
                const st = cov?.states[d] ?? "unresolved";
                const label = st === "unresolved" ? "Unresolved" : COVERAGE_STATE_LABELS[st];
                const tone = coverageTone(st);
                return (
                  <Badge tone={tone} className="shrink-0">
                    {label}
                  </Badge>
                );
              })()}{" "}
              <span>
                {DIMENSION_LABELS[d]}
                {cov?.reasons[d] ? (
                  <span className="text-fg-muted block text-xs">{cov.reasons[d]}</span>
                ) : null}
                <CoverageEvidenceLine ev={cov?.evidence[d]} />
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel
        id="rerun"
        title="Re-run a data job for this school"
        description="Queued here as a request; the scheduled Data jobs workflow or an operator runs it with npm run data:queue. Findings from school sites still go to review."
      >
        <JobRequestForm school={slug} returnTo={`/admin/health/${slug}`} />
      </Panel>
      {reports.length ? (
        <Panel id="reports" title="Issue reports about this school">
          <ul className="space-y-1 text-sm">
            {reports.map((r) => (
              <li key={r.number}>
                <Link className="link" href={`/admin/issues/${r.number}`}>
                  #{r.number}
                </Link>{" "}
                {ISSUE_CATEGORY_LABELS[r.category]} · {ISSUE_STATUS_LABELS[r.status]}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Panel id="targets" title="Crawl targets (admissions pages)">
        {targets.length ? (
          <ul className="divide-border divide-y text-xs">
            {targets.map((t) => (
              <li key={t.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className="break-all">{t.url}</span>
                <span className="text-fg-muted">
                  HTTP {t.lastHttpStatus ?? "—"} · last success{" "}
                  {t.lastSuccessAt
                    ? new Date(t.lastSuccessAt).toLocaleDateString("en-US")
                    : "never"}{" "}
                  · last parse{" "}
                  {t.lastParseAt ? new Date(t.lastParseAt).toLocaleDateString("en-US") : "never"}
                  {t.lastError ? ` · ${t.lastError}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">No crawl targets discovered yet.</p>
        )}
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          id="candidates"
          title="Candidate changes"
          description={
            <Link href="/admin/changes" className="link">
              Open review queue
            </Link>
          }
        >
          <ul className="divide-border divide-y text-xs">
            {pending.map((c) => (
              <li key={c.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  {humanize(c.entityTable)} · {c.field === "__record__" ? "new record" : c.field}
                </span>
                <Badge tone={changeStatusTone(c.status)}>{humanize(c.status)}</Badge>
              </li>
            ))}
            {pending.length === 0 ? <li className="text-fg-muted py-1.5">None.</li> : null}
          </ul>
        </Panel>
        <Panel id="errors" title="Ingestion errors">
          <ul className="divide-border divide-y text-xs">
            {errors.map((e) => (
              <li key={e.id} className="py-1.5">
                <span className="font-mono">
                  {e.stage}/{e.code}
                </span>{" "}
                — {e.message}
              </li>
            ))}
            {errors.length === 0 ? <li className="text-fg-muted py-1.5">None.</li> : null}
          </ul>
        </Panel>
        <Panel
          id="overrides"
          title="Manual overrides"
          description={
            <Link href="/admin/overrides" className="link">
              Manage
            </Link>
          }
        >
          <ul className="divide-border divide-y text-xs">
            {overrides.map((o) => (
              <li key={o.id} className="py-1.5">
                {humanize(o.entityTable)}.{o.field}: {JSON.stringify(o.previousValue)} →{" "}
                {JSON.stringify(o.newValue)} {o.revokedAt ? "(revoked)" : ""} — {o.reason}
              </li>
            ))}
            {overrides.length === 0 ? <li className="text-fg-muted py-1.5">None.</li> : null}
          </ul>
        </Panel>
        <Panel id="revisions" title="Recent revisions">
          <ul className="divide-border divide-y text-xs">
            {revisions.map((r) => (
              <li key={r.id} className="py-1.5">
                {new Date(r.appliedAt).toLocaleDateString("en-US")} · {humanize(r.entityTable)} ·{" "}
                {r.field === "__created__" ? "created" : r.field} · by{" "}
                {r.appliedBy.startsWith("ingestion:") ? r.appliedBy : "admin"}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
