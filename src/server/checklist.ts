import "server-only";
import { and, eq } from "drizzle-orm";
import {
  admissionsRequirements,
  applicationChecklistItems,
  applicationDeadlines,
  essayPrompts,
  recommendationRequirements,
  testPolicies,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import type { UserTx } from "@/lib/db/user-scope";

export type GeneratedItem = {
  requirementKey: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  sortOrder: number;
};

type EssayRow = typeof essayPrompts.$inferSelect;

function essayTitle(e: EssayRow): string {
  const optional = e.requirement === "optional" ? " (optional)" : "";
  return `${e.title}${optional}`;
}

function essayDescription(e: EssayRow): string | null {
  return (
    [
      e.pageLimit ? `${e.pageLimit} page limit` : null,
      e.wordLimit ? `${e.wordLimit} words` : null,
      e.formattingNotes,
    ]
      .filter(Boolean)
      .join(" · ") || null
  );
}

function recommendationTitle(count: number | null): string {
  const plural = count === 1 ? "" : "s";
  return `${count} letter${plural} of recommendation`;
}

function feeTitle(fee: number): string {
  return fee === 0 ? "Application fee (none charged)" : `Application fee ($${fee}) or fee waiver`;
}

/**
 * Build checklist items for an application from VERIFIED requirement data only. Nothing is
 * generated from unverified or guessed requirements; when a school has no verified data the
 * list contains only the generic "confirm official instructions" task.
 */
export async function buildRequirementItems(
  lawSchoolId: string,
  cycleId: string,
  track: "full_time" | "part_time" | "other",
): Promise<GeneratedItem[]> {
  const db = getDb();
  const v = "verified" as const;
  const [reqs, essays, tests, recs, deadlines] = await Promise.all([
    db
      .select()
      .from(admissionsRequirements)
      .where(
        and(
          eq(admissionsRequirements.lawSchoolId, lawSchoolId),
          eq(admissionsRequirements.cycleId, cycleId),
          eq(admissionsRequirements.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(essayPrompts)
      .where(
        and(
          eq(essayPrompts.lawSchoolId, lawSchoolId),
          eq(essayPrompts.cycleId, cycleId),
          eq(essayPrompts.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(testPolicies)
      .where(
        and(
          eq(testPolicies.lawSchoolId, lawSchoolId),
          eq(testPolicies.cycleId, cycleId),
          eq(testPolicies.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(recommendationRequirements)
      .where(
        and(
          eq(recommendationRequirements.lawSchoolId, lawSchoolId),
          eq(recommendationRequirements.cycleId, cycleId),
          eq(recommendationRequirements.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(applicationDeadlines)
      .where(
        and(
          eq(applicationDeadlines.lawSchoolId, lawSchoolId),
          eq(applicationDeadlines.cycleId, cycleId),
          eq(applicationDeadlines.verificationStatus, v),
        ),
      ),
  ]);
  const req = reqs.find((r) => r.track === track) ?? reqs[0];
  const regular = deadlines
    .filter((d) => d.track === track || d.track === "full_time")
    .find((d) => ["regular", "priority", "final"].includes(d.kind));
  const due = regular?.deadlineDate ?? null;
  const items: GeneratedItem[] = [];
  let order = 0;
  items.push({
    requirementKey: "confirm-instructions",
    title: "Read the school's official application instructions",
    description:
      "Confirm every requirement on the school's own admissions site and in your LSAC account before submitting.",
    dueDate: due,
    sortOrder: order++,
  });
  if (req?.casRequired)
    items.push({
      requirementKey: "cas-report",
      title: "LSAC Credential Assembly Service report",
      description: "Transcripts and letters are submitted through LSAC CAS.",
      dueDate: due,
      sortOrder: order++,
    });
  for (const t of tests.filter((x) => x.accepted)) {
    items.push({
      requirementKey: `test:${t.test}`,
      title: `${t.test.toUpperCase().replace("_", "-")} score (accepted)`,
      description: t.timingNotes ?? null,
      dueDate: due,
      sortOrder: order++,
    });
  }
  for (const e of essays) {
    items.push({
      requirementKey: `essay:${e.id}`,
      title: essayTitle(e),
      description: essayDescription(e),
      dueDate: due,
      sortOrder: order++,
    });
  }
  const r = recs[0];
  if (r && (r.requiredCount ?? r.minimumCount)) {
    items.push({
      requirementKey: "recommendations",
      title: recommendationTitle(r.requiredCount ?? r.minimumCount),
      description: r.maximumCount ? `Up to ${r.maximumCount} accepted.` : null,
      dueDate: due,
      sortOrder: order++,
    });
  }
  if (req?.resumeRequired)
    items.push({
      requirementKey: "resume",
      title: "Résumé",
      description: null,
      dueDate: due,
      sortOrder: order++,
    });
  if (req?.applicationFee !== null && req?.applicationFee !== undefined) {
    items.push({
      requirementKey: "fee",
      title: feeTitle(req.applicationFee),
      description: req.feeWaiverInfo ?? null,
      dueDate: due,
      sortOrder: order++,
    });
  }
  return items;
}

/** Insert generated items that are not already present (idempotent by requirement key). */
export async function syncRequirementItems(
  tx: UserTx,
  userId: string,
  applicationId: string,
  items: GeneratedItem[],
) {
  if (!items.length) return 0;
  const res = await tx
    .insert(applicationChecklistItems)
    .values(items.map((i) => ({ ...i, userId, applicationId, source: "requirement" as const })))
    .onConflictDoNothing()
    .returning({ id: applicationChecklistItems.id });
  return res.length;
}
