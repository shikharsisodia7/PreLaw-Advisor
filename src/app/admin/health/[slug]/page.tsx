import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import {
  candidateChanges,
  crawlTargets,
  ingestionErrors,
  manualOverrides,
  recordRevisions,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { getSchoolBySlug } from "@/server/school";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function SchoolHealth({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdminPage("/admin/health/slug");
  const { slug } = await params;
  const school = await getSchoolBySlug(slug);
  if (!school) notFound();
  const db = getDb();
  const [report, pending, errors, overrides, revisions, targets] = await Promise.all([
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
  ]);
  const cov = report.schools.find((s) => s.slug === slug);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">{school.name}</h2>
        <Link href={`/schools/${slug}`} className="text-primary text-sm hover:underline">
          Public page →
        </Link>
      </div>
      <Card>
        <CardHeader title="Coverage" />
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {COVERAGE_DIMENSIONS.map((d) => (
            <li key={d} className="flex items-center gap-2">
              {cov?.[d] ? (
                <Badge tone="success">Present</Badge>
              ) : (
                <Badge tone="danger">Missing</Badge>
              )}{" "}
              {DIMENSION_LABELS[d]}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Crawl targets (admissions pages)" />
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
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Candidate changes"
            description={
              <Link href="/admin/changes" className="link">
                Open review queue
              </Link>
            }
          />
          <ul className="divide-border divide-y text-xs">
            {pending.map((c) => (
              <li key={c.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  {humanize(c.entityTable)} · {c.field === "__record__" ? "new record" : c.field}
                </span>
                <Badge
                  tone={
                    c.status === "pending"
                      ? "warning"
                      : c.status === "rejected"
                        ? "danger"
                        : "success"
                  }
                >
                  {humanize(c.status)}
                </Badge>
              </li>
            ))}
            {pending.length === 0 ? <li className="text-fg-muted py-1.5">None.</li> : null}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Ingestion errors" />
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
        </Card>
        <Card>
          <CardHeader
            title="Manual overrides"
            description={
              <Link href="/admin/overrides" className="link">
                Manage
              </Link>
            }
          />
          <ul className="divide-border divide-y text-xs">
            {overrides.map((o) => (
              <li key={o.id} className="py-1.5">
                {humanize(o.entityTable)}.{o.field}: {JSON.stringify(o.previousValue)} →{" "}
                {JSON.stringify(o.newValue)} {o.revokedAt ? "(revoked)" : ""} — {o.reason}
              </li>
            ))}
            {overrides.length === 0 ? <li className="text-fg-muted py-1.5">None.</li> : null}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recent revisions" />
          <ul className="divide-border divide-y text-xs">
            {revisions.map((r) => (
              <li key={r.id} className="py-1.5">
                {new Date(r.appliedAt).toLocaleDateString("en-US")} · {humanize(r.entityTable)} ·{" "}
                {r.field === "__created__" ? "created" : r.field} · by{" "}
                {r.appliedBy.startsWith("ingestion:") ? r.appliedBy : "admin"}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
