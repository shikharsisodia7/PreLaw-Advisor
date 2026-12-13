"use server";

import { and, desc, eq, inArray, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  applicantPracticeInterests,
  applicantProfileMajors,
  applicantProfiles,
  applicantTestScores,
  cipFields,
  practiceAreas,
  applicationDeadlines,
  applications,
  essaySchoolLinks,
  essayVersionComments,
  essayVersions,
  recommenders,
  recommendationTracking,
  userDeadlines,
  userEssays,
  userNotes,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { consumeRateLimit } from "@/lib/rate-limit";
import { withUserScope } from "@/lib/db/user-scope";
import { REGIONS, STATES } from "@/lib/geo";
import { getSessionUser } from "@/lib/session";
import { ESSAY_STATUSES, LETTER_SCHOOL_STATUSES, RECOMMENDATION_STATUSES } from "@/lib/status";
import { CAREER_SETTING_KEYS, FORMAT_PREFERENCE_KEYS } from "@/lib/taxonomy/career-settings";
import { majorLabel } from "@/lib/taxonomy/cip";
import { buildMajorRows, legacyFormatPreference } from "@/lib/taxonomy/profile";
import { CURRENT_FORMAT_START } from "@/lib/lsat/validation";
import { isJdNextScore, JD_NEXT_SCALE, JD_NEXT_SCALE_TEXT } from "@/lib/lsat/jd-next";
import { ensureCycle } from "@/server/cycles";
import { type ActionResult, fail, ok } from "./result";

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));
const optDate = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null));
// `.optional()` before the transform: in Zod 4 a union containing undefined is still a
// required object key once transformed.
const optNum = (min: number, max: number) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), {
      message: `Must be between ${min} and ${max}`,
    });

async function requireSession() {
  const u = await getSessionUser();
  return u;
}
const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");

// ── Profile ─────────────────────────────────────────────────────────────────

const profileSchema = z.object({
  fullName: optText(120),
  graduationYear: optNum(1950, 2100),
  undergraduateInstitution: optText(200),
  undergraduateMajor: optText(200),
  casGpa: optNum(0, 4.33),
  selfReportedGpa: optNum(0, 4.33),
  cycle: z
    .string()
    .regex(/^\d{4}-\d{4}$/)
    .optional()
    .nullable(),
  preferredRegions: z
    .array(z.enum(REGIONS as unknown as [string, ...string[]]))
    .max(5)
    .default([]),
  preferredStates: z
    .array(z.string().refine((s) => s in STATES))
    .max(20)
    .default([]),
  careerInterests: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  ftPtPreference: z.enum(["full_time", "part_time", "either"]).optional().nullable(),
  /** Majors and minors. When omitted, the stored ones are left as they are. */
  majors: z
    .array(
      z.object({
        kind: z.enum(["primary_major", "additional_major", "minor"]),
        text: z.string().max(200).default(""),
        code: z
          .string()
          .max(8)
          .default("")
          .refine((c) => c === "" || /^\d{2}\.\d{2}(\d{2})?$/.test(c), "Invalid field code"),
      }),
    )
    .max(8)
    .optional(),
  /** Slugs of areas of law. Kept apart from career settings. */
  practiceAreas: z
    .array(
      z
        .string()
        .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        .max(80),
    )
    .max(12)
    .optional(),
  careerSettings: z
    .array(z.string().refine((k) => CAREER_SETTING_KEYS.has(k), "Unknown career setting"))
    .max(14)
    .optional(),
  formatPreferences: z
    .array(z.string().refine((k) => FORMAT_PREFERENCE_KEYS.has(k), "Unknown format"))
    .max(3)
    .optional(),
  desiredStartYear: optNum(2000, 2100),
  annualBudget: optNum(0, 1_000_000),
  goals: optText(2000),
  notes: optText(5000),
});

export type ProfileInput = z.input<typeof profileSchema>;

type MajorRows = ReturnType<typeof buildMajorRows>;

function undergraduateMajorPatch(
  rows: MajorRows | null,
  titles: Map<string, string>,
  undergraduateMajor: z.output<typeof profileSchema>["undergraduateMajor"],
) {
  if (rows) {
    const primary = rows.find((r) => r.kind === "primary_major");
    return {
      undergraduateMajor: primary
        ? majorLabel({
            cipTitle: primary.cipCode ? titles.get(primary.cipCode) : null,
            customName: primary.customName,
            originalText: primary.originalText,
          }).slice(0, 200)
        : null,
    };
  }
  return undergraduateMajor !== undefined ? { undergraduateMajor } : {};
}

export async function saveProfile(input: ProfileInput): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = profileSchema.safeParse(input);
  if (!p.success)
    return fail(
      p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      "invalid",
    );
  const {
    cycle,
    majors,
    practiceAreas: areaSlugs,
    careerSettings,
    formatPreferences,
    ...d
  } = p.data;
  const cycleRow = cycle ? await ensureCycle(cycle) : null;

  // Reference data is looked up before the user-scoped transaction begins.
  const codes = [...new Set((majors ?? []).map((m) => m.code).filter(Boolean))];
  const titles = new Map(
    codes.length
      ? (
          await getDb()
            .select({ code: cipFields.code, title: cipFields.title })
            .from(cipFields)
            .where(inArray(cipFields.code, codes))
        ).map((r) => [r.code, r.title] as const)
      : [],
  );
  const areaIds = areaSlugs?.length
    ? (
        await getDb()
          .select({ id: practiceAreas.id })
          .from(practiceAreas)
          .where(and(inArray(practiceAreas.slug, areaSlugs), eq(practiceAreas.status, "active")))
      ).map((r) => r.id)
    : [];

  await withUserScope(u.id, async (tx) => {
    const existing = majors
      ? await tx.select().from(applicantProfileMajors).orderBy(applicantProfileMajors.position)
      : [];
    const rows = majors ? buildMajorRows(majors, titles, existing) : null;
    const { careerInterests, undergraduateMajor, ftPtPreference, ...rest } = d;
    const values = {
      ...rest,
      // Older columns are kept in step so nothing that still reads them goes stale.
      ...undergraduateMajorPatch(rows, titles, undergraduateMajor),
      ...(careerInterests ? { careerInterests } : {}),
      ...(careerSettings ? { careerSettings: [...new Set(careerSettings)] } : {}),
      ...(formatPreferences
        ? {
            formatPreferences: [...new Set(formatPreferences)],
            ftPtPreference: legacyFormatPreference(formatPreferences),
          }
        : { ftPtPreference: ftPtPreference ?? null }),
      cycleId: cycleRow?.id ?? null,
      updatedAt: new Date(),
    };
    await tx
      .insert(applicantProfiles)
      .values({ userId: u.id, ...values })
      .onConflictDoUpdate({ target: applicantProfiles.userId, set: values });
    if (rows) {
      await tx.delete(applicantProfileMajors).where(eq(applicantProfileMajors.userId, u.id));
      if (rows.length)
        await tx.insert(applicantProfileMajors).values(rows.map((r) => ({ ...r, userId: u.id })));
    }
    if (areaSlugs) {
      await tx
        .delete(applicantPracticeInterests)
        .where(eq(applicantPracticeInterests.userId, u.id));
      if (areaIds.length)
        await tx
          .insert(applicantPracticeInterests)
          .values(areaIds.map((id) => ({ userId: u.id, practiceAreaId: id })));
    }
  });
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return ok();
}

const scoreSchema = z
  .object({
    test: z.enum(["lsat", "gre", "jd_next"]),
    lsatScore: optNum(120, 180),
    greVerbal: optNum(130, 170),
    greQuant: optNum(130, 170),
    greWriting: optNum(0, 6),
    jdNextScore: optNum(JD_NEXT_SCALE.min, JD_NEXT_SCALE.max).refine(
      (v) => v === null || isJdNextScore(v),
      `A JD-Next score is ${JD_NEXT_SCALE_TEXT}.`,
    ),
    testDate: optDate,
    isPlanned: z.boolean().default(false),
  })
  .refine((s) => s.isPlanned || hasScoreFor(s), {
    message: "Enter the score (or mark the test as planned).",
  });

type ScoreInput = z.output<typeof scoreSchema>;

type ScoreFields = {
  test: "lsat" | "gre" | "jd_next";
  lsatScore: number | null;
  greVerbal: number | null;
  greQuant: number | null;
  jdNextScore: number | null;
};

function hasScoreFor(s: ScoreFields): boolean {
  if (s.test === "lsat") return s.lsatScore !== null;
  if (s.test === "jd_next") return s.jdNextScore !== null;
  return s.greVerbal !== null && s.greQuant !== null;
}

/** Keep only the score columns that belong to the chosen test, and none for a planned test. */
function scoreColumns(d: ScoreInput) {
  const keep = !d.isPlanned;
  return {
    lsatScore: keep && d.test === "lsat" ? d.lsatScore : null,
    greVerbal: keep && d.test === "gre" ? d.greVerbal : null,
    greQuant: keep && d.test === "gre" ? d.greQuant : null,
    greWriting: keep && d.test === "gre" ? d.greWriting : null,
    jdNextScore: keep && d.test === "jd_next" ? d.jdNextScore : null,
  };
}

function officialTestFormat(test: ScoreInput["test"], testDate: string | null) {
  if (test !== "lsat" || !testDate) return "unknown" as const;
  return testDate >= CURRENT_FORMAT_START ? ("current" as const) : ("pre_2024_with_ar" as const);
}

export async function addTestScore(input: z.input<typeof scoreSchema>): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = scoreSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid score.", "invalid");
  const d = p.data;
  // Scores added on the profile are official attempts. A planned test is "scheduled"; an
  // official LSAT's format follows from its date (Analytical Reasoning ended with June 2024).
  const testFormat = officialTestFormat(d.test, d.testDate);
  await withUserScope(u.id, (tx) =>
    tx.insert(applicantTestScores).values({
      test: d.test,
      testDate: d.testDate,
      isPlanned: d.isPlanned,
      ...scoreColumns(d),
      userId: u.id,
      attemptKind: "official",
      attemptStatus: d.isPlanned ? "scheduled" : "completed",
      testFormat,
    }),
  );
  revalidatePath("/profile");
  revalidatePath("/lsat", "layout");
  return ok();
}

export async function deleteTestScore(id: string): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) =>
    tx.delete(applicantTestScores).where(eq(applicantTestScores.id, id)),
  );
  revalidatePath("/profile");
  revalidatePath("/lsat", "layout");
  return ok();
}

// ── Advisor comments on essay versions (student) ───────────────────────────

/**
 * Student: mark an advisor's comment resolved, or reopen it. Comments are never deleted; the
 * database lets the student change only the resolved fields of their own rows.
 */
export async function setEssayCommentResolved(input: {
  id: string;
  resolved: boolean;
}): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = z.object({ id: uuid, resolved: z.boolean() }).safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(u.id, (tx) =>
    tx
      .update(essayVersionComments)
      .set(
        p.data.resolved
          ? { resolvedAt: new Date(), resolvedBy: u.id }
          : { resolvedAt: null, resolvedBy: null },
      )
      .where(and(eq(essayVersionComments.id, p.data.id), eq(essayVersionComments.userId, u.id)))
      .returning({ essayId: essayVersionComments.essayId }),
  );
  if (!rows[0]) return fail("Comment not found.", "not_found");
  revalidatePath(`/essays/${rows[0].essayId}`);
  revalidatePath("/advisor-portal", "layout");
  return ok();
}

// ── Essays ──────────────────────────────────────────────────────────────────

const essaySchema = z.object({
  id: uuid.optional(),
  title: z.string().trim().min(1, "Give the essay a title").max(200),
  kind: z.enum([
    "personal_statement",
    "diversity",
    "why_school",
    "addendum",
    "optional",
    "supplemental",
    "character_fitness",
    "other",
  ]),
  customKind: optText(80),
  isMaster: z.boolean().default(false),
  promptText: optText(10_000),
  sourceUrl: z
    .string()
    .max(2000)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null))
    .refine((s) => s === null || /^https?:\/\//i.test(s), {
      message: "Source URL must start with http(s)://",
    }),
  wordLimit: optNum(1, 20_000),
  characterLimit: optNum(1, 200_000),
  pageLimit: optNum(0.5, 50),
  status: z.enum(ESSAY_STATUSES).default("not_started"),
});

export async function saveEssay(
  input: z.input<typeof essaySchema>,
): Promise<ActionResult<{ id: string }>> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = essaySchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid essay.", "invalid");
  const { id, ...d } = p.data;
  const saved = await withUserScope(u.id, async (tx) => {
    if (id) {
      const r = await tx
        .update(userEssays)
        .set({ ...d, updatedAt: new Date() })
        .where(eq(userEssays.id, id))
        .returning({ id: userEssays.id });
      return r[0]?.id ?? null;
    }
    const [r] = await tx
      .insert(userEssays)
      .values({ ...d, userId: u.id })
      .returning({ id: userEssays.id });
    return r!.id;
  });
  if (!saved) return fail("Essay not found.", "not_found");
  revalidatePath("/essays");
  revalidatePath(`/essays/${saved}`);
  return ok({ id: saved });
}

function counts(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return { wordCount: words, characterCount: text.length };
}

const versionSchema = z.object({
  essayId: uuid,
  content: z.string().max(200_000),
  note: optText(300),
});

export async function saveEssayVersion(
  input: z.input<typeof versionSchema>,
): Promise<ActionResult<{ versionNumber: number }>> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = versionSchema.safeParse(input);
  if (!p.success) return fail("Essay text is too long.", "invalid");
  const limited = await consumeRateLimit(`essay-save:${u.id}`, { window: 3600, max: 300 });
  if (!limited.allowed)
    return fail("You are saving very quickly. Wait a moment and try again.", "rate_limited");
  const res = await withUserScope(u.id, async (tx) => {
    const essay = (
      await tx
        .select({ id: userEssays.id, status: userEssays.status })
        .from(userEssays)
        .where(eq(userEssays.id, p.data.essayId))
        .limit(1)
    )[0];
    if (!essay) return null;
    const [m] = await tx
      .select({ n: max(essayVersions.versionNumber) })
      .from(essayVersions)
      .where(eq(essayVersions.essayId, essay.id));
    const versionNumber = (m?.n ?? 0) + 1;
    if (versionNumber > 500) return "limit" as const;
    await tx.insert(essayVersions).values({
      userId: u.id,
      essayId: essay.id,
      versionNumber,
      content: p.data.content,
      note: p.data.note,
      ...counts(p.data.content),
    });
    await tx
      .update(userEssays)
      .set({
        updatedAt: new Date(),
        status: essay.status === "not_started" ? "drafting" : essay.status,
      })
      .where(eq(userEssays.id, essay.id));
    return versionNumber;
  });
  if (res === null) return fail("Essay not found.", "not_found");
  if (res === "limit")
    return fail("This essay has reached its limit of 500 saved versions.", "invalid");
  revalidatePath(`/essays/${p.data.essayId}`);
  revalidatePath("/essays");
  return ok({ versionNumber: res });
}

export async function deleteEssay(id: string): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) => tx.delete(userEssays).where(eq(userEssays.id, id)));
  revalidatePath("/essays");
  return ok();
}

const linkSchema = z.object({ essayId: uuid, applicationId: uuid, link: z.boolean() });

export async function setEssayApplicationLink(
  input: z.input<typeof linkSchema>,
): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = linkSchema.safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  try {
    await withUserScope(u.id, async (tx) => {
      if (p.data.link) {
        await tx
          .insert(essaySchoolLinks)
          .values({ userId: u.id, essayId: p.data.essayId, applicationId: p.data.applicationId })
          .onConflictDoNothing();
      } else {
        await tx
          .delete(essaySchoolLinks)
          .where(
            and(
              eq(essaySchoolLinks.essayId, p.data.essayId),
              eq(essaySchoolLinks.applicationId, p.data.applicationId),
            ),
          );
      }
    });
  } catch {
    // RLS WITH CHECK rejects links to essays/applications the user does not own.
    return fail("Essay or application not found.", "not_found");
  }
  revalidatePath(`/essays/${p.data.essayId}`);
  revalidatePath(`/applications/${p.data.applicationId}`);
  return ok();
}

// ── Recommenders ────────────────────────────────────────────────────────────

const recSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Enter the recommender's name").max(120),
  relationship: optText(120),
  organization: optText(200),
  email: z
    .string()
    .max(254)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null))
    .refine((s) => s === null || z.string().email().safeParse(s).success, {
      message: "Enter a valid email address",
    }),
  status: z.enum(RECOMMENDATION_STATUSES).default("planned"),
  requestedOn: optDate,
  targetDate: optDate,
  completedOn: optDate,
  followUpOn: optDate,
  notes: optText(5000),
});

export async function saveRecommender(
  input: z.input<typeof recSchema>,
): Promise<ActionResult<{ id: string }>> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = recSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid recommender.", "invalid");
  const { id, ...d } = p.data;
  const saved = await withUserScope(u.id, async (tx) => {
    if (id)
      return (
        (
          await tx
            .update(recommenders)
            .set({ ...d, updatedAt: new Date() })
            .where(eq(recommenders.id, id))
            .returning({ id: recommenders.id })
        )[0]?.id ?? null
      );
    return (
      await tx
        .insert(recommenders)
        .values({ ...d, userId: u.id })
        .returning({ id: recommenders.id })
    )[0]!.id;
  });
  if (!saved) return fail("Recommender not found.", "not_found");
  revalidatePath("/recommenders");
  revalidatePath("/dashboard");
  return ok({ id: saved });
}

export async function deleteRecommender(id: string): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) => tx.delete(recommenders).where(eq(recommenders.id, id)));
  revalidatePath("/recommenders");
  return ok();
}

const assignSchema = z.object({ recommenderId: uuid, applicationId: uuid, assigned: z.boolean() });

export async function assignRecommender(
  input: z.input<typeof assignSchema>,
): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = assignSchema.safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  try {
    await withUserScope(u.id, async (tx) => {
      if (p.data.assigned) {
        await tx
          .insert(recommendationTracking)
          .values({
            userId: u.id,
            recommenderId: p.data.recommenderId,
            applicationId: p.data.applicationId,
            assigned: true,
          })
          .onConflictDoUpdate({
            target: [recommendationTracking.recommenderId, recommendationTracking.applicationId],
            set: { assigned: true },
          });
      } else {
        await tx
          .delete(recommendationTracking)
          .where(
            and(
              eq(recommendationTracking.recommenderId, p.data.recommenderId),
              eq(recommendationTracking.applicationId, p.data.applicationId),
            ),
          );
      }
    });
  } catch {
    return fail("Recommender or application not found.", "not_found");
  }
  revalidatePath("/recommenders");
  revalidatePath(`/applications/${p.data.applicationId}`);
  return ok();
}

const letterStatusSchema = z.object({
  recommenderId: uuid,
  applicationId: uuid,
  schoolStatus: z.enum(LETTER_SCHOOL_STATUSES),
});

/** Record where one letter stands for one school (the letter must be assigned to it). */
export async function setLetterSchoolStatus(
  input: z.input<typeof letterStatusSchema>,
): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = letterStatusSchema.safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const updated = await withUserScope(u.id, (tx) =>
    tx
      .update(recommendationTracking)
      .set({ schoolStatus: p.data.schoolStatus })
      .where(
        and(
          eq(recommendationTracking.recommenderId, p.data.recommenderId),
          eq(recommendationTracking.applicationId, p.data.applicationId),
        ),
      )
      .returning({ id: recommendationTracking.id }),
  );
  if (!updated.length) return fail("Assign this recommender to the school first.", "not_found");
  revalidatePath("/recommenders");
  revalidatePath(`/applications/${p.data.applicationId}`);
  return ok();
}

// ── Deadlines ───────────────────────────────────────────────────────────────

const deadlineSchema = z.object({
  id: uuid.optional(),
  title: z.string().trim().min(1, "Enter a title").max(200),
  kind: z.enum([
    "application_open",
    "priority",
    "regular",
    "final",
    "early_decision",
    "early_decision_2",
    "rolling",
    "scholarship",
    "financial_aid",
    "seat_deposit",
    "second_deposit",
    "other",
  ]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  dueTime: z
    .string()
    .optional()
    .nullable()
    .transform((s) => (s && /^\d{2}:\d{2}$/.test(s) ? `${s}:00` : null)),
  timeZone: optText(60),
  applicationId: uuid.optional().nullable(),
  notes: optText(2000),
});

export async function saveDeadline(input: z.input<typeof deadlineSchema>): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const p = deadlineSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid deadline.", "invalid");
  const { id, applicationId, ...d } = p.data;
  const result = await withUserScope(u.id, async (tx) => {
    let lawSchoolId: string | null = null;
    if (applicationId) {
      const app = (
        await tx
          .select({ s: applications.lawSchoolId })
          .from(applications)
          .where(eq(applications.id, applicationId))
          .limit(1)
      )[0];
      if (!app) return "missing" as const;
      lawSchoolId = app.s;
    }
    const values = {
      ...d,
      applicationId: applicationId ?? null,
      lawSchoolId,
      updatedAt: new Date(),
    };
    if (id) {
      const r = await tx
        .update(userDeadlines)
        .set(values)
        .where(eq(userDeadlines.id, id))
        .returning({ id: userDeadlines.id });
      return r[0] ? ("ok" as const) : ("missing" as const);
    }
    await tx.insert(userDeadlines).values({ ...values, userId: u.id, source: "user" });
    return "ok" as const;
  });
  if (result === "missing") return fail("Not found.", "not_found");
  revalidatePath("/deadlines");
  revalidatePath("/dashboard");
  return ok();
}

export async function toggleDeadlineDone(id: string, done: boolean): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) =>
    tx
      .update(userDeadlines)
      .set({ completedAt: done ? new Date() : null, updatedAt: new Date() })
      .where(eq(userDeadlines.id, id)),
  );
  revalidatePath("/deadlines");
  revalidatePath("/dashboard");
  return ok();
}

export async function deleteDeadline(id: string): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) => tx.delete(userDeadlines).where(eq(userDeadlines.id, id)));
  revalidatePath("/deadlines");
  return ok();
}

/** Copy the verified official deadlines for an application into the user's calendar. */
export async function importOfficialDeadlines(
  applicationId: string,
): Promise<ActionResult<{ added: number }>> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(applicationId).success) return fail("Invalid request.", "invalid");
  const app = await withUserScope(
    u.id,
    async (tx) =>
      (await tx.select().from(applications).where(eq(applications.id, applicationId)).limit(1))[0],
  );
  if (!app) return fail("Application not found.", "not_found");
  const official = await getDb()
    .select()
    .from(applicationDeadlines)
    .where(
      and(
        eq(applicationDeadlines.lawSchoolId, app.lawSchoolId),
        eq(applicationDeadlines.cycleId, app.cycleId),
        eq(applicationDeadlines.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(applicationDeadlines.deadlineDate));
  if (!official.length) return ok({ added: 0 });
  const added = await withUserScope(u.id, async (tx) => {
    const rows = await tx
      .insert(userDeadlines)
      .values(
        official.map((d) => ({
          userId: u.id,
          applicationId: app.id,
          lawSchoolId: app.lawSchoolId,
          officialDeadlineId: d.id,
          source: "official" as const,
          kind: d.kind,
          title: d.label,
          dueDate: d.deadlineDate,
          dueTime: d.deadlineTime,
          timeZone: d.timeZone,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: userDeadlines.id });
    return rows.length;
  });
  revalidatePath("/deadlines");
  revalidatePath(`/applications/${applicationId}`);
  return ok({ added });
}

// ── Notes ───────────────────────────────────────────────────────────────────

export async function addNote(input: {
  applicationId?: string | null;
  body: string;
}): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  const body = (input.body ?? "").trim();
  if (!body || body.length > 10_000) return fail("Notes must be 1–10,000 characters.", "invalid");
  if (input.applicationId && !uuid.safeParse(input.applicationId).success)
    return fail("Invalid request.", "invalid");
  try {
    await withUserScope(u.id, (tx) =>
      tx
        .insert(userNotes)
        .values({ userId: u.id, applicationId: input.applicationId ?? null, body }),
    );
  } catch {
    return fail("Application not found.", "not_found");
  }
  if (input.applicationId) revalidatePath(`/applications/${input.applicationId}`);
  return ok();
}

export async function deleteNote(id: string): Promise<ActionResult> {
  const u = await requireSession();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) => tx.delete(userNotes).where(eq(userNotes.id, id)));
  revalidatePath("/applications");
  return ok();
}
