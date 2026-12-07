"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  adminAuditLog,
  issueReports,
  lawSchools,
  legalOpportunities,
  opportunityReviewActions,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { clientIp } from "@/lib/client-ip";
import { consumeRateLimit } from "@/lib/rate-limit";
import { assertAdmin, getSessionUser } from "@/lib/session";
import {
  adminIssueUpdateSchema,
  cleanPagePath,
  feedbackItemSchema,
  issueReportSchema,
  spamReason,
} from "@/lib/issue-reports";

/** Per address: a person reporting several problems in one sitting is fine, a flood is not. */
const PER_IP = { window: 60 * 60, max: 8 };
/** Site-wide ceiling so a distributed flood cannot fill the admin queue. */
const GLOBAL = { window: 24 * 60 * 60, max: 300 };

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
};

function back(params: Record<string, string>, base = "/report"): never {
  redirect(`${base}?${new URLSearchParams(params).toString()}`);
}

/** A published Experience Finder listing by slug (reports may only point at public listings). */
async function opportunityFor(slug: string | undefined) {
  if (!slug || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const [row] = await getDb()
    .select({ id: legalOpportunities.id, slug: legalOpportunities.slug })
    .from(legalOpportunities)
    .where(
      and(eq(legalOpportunities.slug, slug), eq(legalOpportunities.publicationStatus, "published")),
    )
    .limit(1);
  return row ?? null;
}

async function schoolIdFor(slug: string | undefined): Promise<string | null> {
  if (!slug) return null;
  const [row] = await getDb()
    .select({ id: lawSchools.id })
    .from(lawSchools)
    .where(eq(lawSchools.slug, slug))
    .limit(1);
  return row?.id ?? null;
}

/**
 * Public "Report an issue" form. Anonymous by default: nothing personal is asked for, and a
 * signed-in reporter is linked by account id only. A report never changes published data.
 */
export async function submitIssueReport(fd: FormData): Promise<void> {
  // A report filed from an Experience Finder listing carries its slug and returns to that page.
  const opportunitySlug = str(fd, "opportunity") || undefined;
  const opportunity = opportunitySlug ? await opportunityFor(opportunitySlug) : null;
  if (opportunitySlug && !opportunity) back({ error: "That listing is not available." });
  const base = opportunity ? `/experience/${opportunity.slug}/report` : "/report";
  const keep = {
    school: str(fd, "school") ?? "",
    section: str(fd, "section") ?? "",
    field: str(fd, "field") ?? "",
    page: str(fd, "pagePath") ?? "",
  };
  const p = issueReportSchema.safeParse({
    category: str(fd, "category"),
    description: str(fd, "description") ?? "",
    school: keep.school,
    section: keep.section,
    field: str(fd, "field") ?? "",
    pagePath: str(fd, "pagePath") ?? "",
    sourceUrl: str(fd, "sourceUrl") ?? "",
  });
  if (!p.success) back({ ...keep, error: p.error.issues[0]?.message ?? "Check the form." }, base);
  const d = p.data;

  const spam = spamReason({
    honeypot: str(fd, "website"),
    startedAt: str(fd, "startedAt"),
    description: d.description,
  });
  // Looks automated: say thank you and store nothing.
  if (spam) back({ ok: "1" }, base);

  const ip = clientIp(await headers());
  const [perIp, global] = await Promise.all([
    consumeRateLimit(`issue-report:${ip}`, PER_IP),
    consumeRateLimit("issue-report:all", GLOBAL),
  ]);
  if (!perIp.allowed || !global.allowed)
    back({ ...keep, error: "Too many reports from here right now. Please try again later." }, base);

  const [user, lawSchoolId] = await Promise.all([getSessionUser(), schoolIdFor(d.school)]);
  const field = [d.section, d.field].filter(Boolean).join(": ") || null;
  const [row] = await getDb()
    .insert(issueReports)
    .values({
      origin: "site_form",
      category: d.category,
      description: d.description,
      pagePath: cleanPagePath(d.pagePath),
      lawSchoolId,
      opportunityId: opportunity?.id ?? null,
      field,
      sourceUrl: d.sourceUrl ?? null,
      reporterUserId: user?.id ?? null,
    })
    .returning({ number: issueReports.number });
  if (opportunity)
    // The listing's review history shows that a student reported a problem.
    await getDb()
      .insert(opportunityReviewActions)
      .values({
        opportunityId: opportunity.id,
        actorId: user?.id ?? null,
        action: "report_received",
        note: `Issue report #${row!.number} (${d.category})`,
      });
  back({ ok: "1", n: String(row!.number) }, base);
}

async function requireAdminOrBack(path: string) {
  try {
    return await assertAdmin();
  } catch {
    redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  }
}

/** Status changes, links and resolution notes for one report. Every change is audited. */
export async function updateIssueReport(fd: FormData): Promise<void> {
  const id = str(fd, "id") ?? "";
  const admin = await requireAdminOrBack("/admin/issues");
  const p = adminIssueUpdateSchema.safeParse({
    id,
    status: str(fd, "status"),
    priority: str(fd, "priority") ?? "normal",
    resolutionNote: str(fd, "resolutionNote") ?? "",
    duplicateOf: str(fd, "duplicateOf") ?? "",
    linkedCandidateChangeId: str(fd, "linkedCandidateChangeId") ?? "",
    linkedRecord: str(fd, "linkedRecord") ?? "",
    featureArea: str(fd, "featureArea") ?? "",
  });
  const db = getDb();
  // Look the report up from the raw id too, so a validation error returns to the same report.
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const [current] = validId
    ? await db.select().from(issueReports).where(eq(issueReports.id, id)).limit(1)
    : [];
  const self = current ? `/admin/issues/${current.number}` : "/admin/issues";
  if (!p.success)
    redirect(`${self}?error=${encodeURIComponent(p.error.issues[0]?.message ?? "Invalid")}`);
  if (!current) redirect("/admin/issues?error=Report%20not%20found");
  const d = p.data;

  let duplicateOfId: string | null = null;
  if (d.status === "duplicate" && d.duplicateOf) {
    const [dup] = await db
      .select({ id: issueReports.id })
      .from(issueReports)
      .where(eq(issueReports.number, Number(d.duplicateOf)))
      .limit(1);
    if (!dup || dup.id === current.id)
      redirect(`${self}?error=${encodeURIComponent("That report number does not exist.")}`);
    duplicateOfId = dup.id;
  }
  const closing = d.status === "resolved" || d.status === "duplicate" || d.status === "rejected";
  const patch = {
    status: d.status,
    priority: d.priority,
    resolutionNote: d.resolutionNote ?? null,
    duplicateOfId,
    linkedCandidateChangeId: d.linkedCandidateChangeId || null,
    linkedRecord: d.linkedRecord ?? null,
    featureArea: d.featureArea ?? null,
    resolvedBy: closing ? admin.id : null,
    resolvedAt: closing ? (current.resolvedAt ?? new Date()) : null,
    updatedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    await tx.update(issueReports).set(patch).where(eq(issueReports.id, current.id));
    await tx.insert(adminAuditLog).values({
      adminId: admin.id,
      action: "issue_report.update",
      entityTable: "issue_reports",
      entityId: current.id,
      details: {
        number: current.number,
        from: { status: current.status, priority: current.priority },
        to: { status: d.status, priority: d.priority },
        note: d.resolutionNote ?? null,
        linkedCandidateChangeId: patch.linkedCandidateChangeId,
        linkedRecord: patch.linkedRecord,
      },
    });
  });
  revalidatePath("/admin/issues");
  redirect(`${self}?ok=${encodeURIComponent("Saved.")}`);
}

/** An administrator records an item from advisor feedback (a meeting, a video transcript). */
export async function createFeedbackItem(fd: FormData): Promise<void> {
  const admin = await requireAdminOrBack("/admin/issues");
  const p = feedbackItemSchema.safeParse({
    origin: str(fd, "origin"),
    category: str(fd, "category"),
    title: str(fd, "title") ?? "",
    description: str(fd, "description") ?? "",
    featureArea: str(fd, "featureArea") ?? "",
    pagePath: str(fd, "pagePath") ?? "",
    externalRef: str(fd, "externalRef") ?? "",
    school: str(fd, "school") ?? "",
    priority: str(fd, "priority") ?? "normal",
  });
  if (!p.success)
    redirect(
      `/admin/issues?error=${encodeURIComponent(p.error.issues[0]?.message ?? "Invalid item")}`,
    );
  const d = p.data;
  const db = getDb();
  const lawSchoolId = await schoolIdFor(d.school);
  const [row] = await db
    .insert(issueReports)
    .values({
      origin: d.origin,
      category: d.category,
      title: d.title,
      description: d.description,
      featureArea: d.featureArea ?? null,
      pagePath: cleanPagePath(d.pagePath),
      externalRef: d.externalRef ?? null,
      lawSchoolId,
      priority: d.priority,
    })
    .returning({ id: issueReports.id, number: issueReports.number });
  await db.insert(adminAuditLog).values({
    adminId: admin.id,
    action: "issue_report.create",
    entityTable: "issue_reports",
    entityId: row!.id,
    details: { number: row!.number, origin: d.origin, title: d.title },
  });
  revalidatePath("/admin/issues");
  redirect(`/admin/issues/${row!.number}?ok=${encodeURIComponent("Item added.")}`);
}
