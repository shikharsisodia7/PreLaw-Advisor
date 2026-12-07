"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applications, financialScenarios, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

/*
 * Financial scenarios. Every amount is the student's own assumption. The session is resolved
 * here, input is validated with Zod, and all reads and writes go through withUserScope so
 * row-level security limits them to the student's own rows.
 */

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null));
/** Whole dollars; blank means 0 (the column default). */
const money = (max: number) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? 0 : v))
    .refine((v) => Number.isFinite(v) && v >= 0 && v <= max, {
      message: `Must be between 0 and ${max.toLocaleString("en-US")}`,
    })
    .transform((v) => Math.round(v));
/** Optional decimal; blank means not entered (null). */
const optRate = (max: number, scale: number) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= max), {
      message: `Must be between 0 and ${max}`,
    })
    .transform((v) => (v === null ? null : Math.round(v * 10 ** scale) / 10 ** scale));
const int = (min: number, max: number, dflt: number) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? dflt : v))
    .refine((v) => Number.isInteger(v) && v >= min && v <= max, {
      message: `Must be a whole number from ${min} to ${max}`,
    });

const scenarioSchema = z.object({
  id: uuid.optional().nullable(),
  name: z.string().trim().min(1, "Give the scenario a name").max(120),
  lawSchoolId: z
    .string()
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null))
    .refine((s) => s === null || uuid.safeParse(s).success, "Invalid school"),
  applicationId: z
    .string()
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null))
    .refine((s) => s === null || uuid.safeParse(s).success, "Invalid application"),
  years: int(1, 6, 3),
  tuitionAnnual: money(500_000),
  feesAnnual: money(200_000),
  housingAnnual: money(200_000),
  foodPersonalAnnual: money(200_000),
  transportationAnnual: money(100_000),
  booksAnnual: money(50_000),
  healthInsuranceAnnual: money(50_000),
  otherAnnual: money(200_000),
  annualIncreasePct: optRate(20, 2).transform((v) => v ?? 0),
  scholarshipAnnual: money(500_000),
  scholarshipConditional: z.boolean().default(false),
  scholarshipConditions: optText(2000),
  grantsAnnual: money(500_000),
  savingsTotal: money(5_000_000),
  familySupportAnnual: money(500_000),
  workIncomeAnnual: money(500_000),
  loanInterestRatePct: optRate(25, 3),
  loanOriginationFeePct: optRate(10, 3),
  repaymentYears: int(1, 30, 10),
  prefillSource: optText(300),
  notes: optText(4000),
});

export type ScenarioFormInput = z.input<typeof scenarioSchema>;

const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");
const issues = (e: z.ZodError) =>
  e.issues
    .slice(0, 3)
    .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
    .join("; ");

export async function saveScenario(
  input: ScenarioFormInput,
): Promise<ActionResult<{ id: string }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = scenarioSchema.safeParse(input);
  if (!p.success) return fail(issues(p.error), "invalid");
  const { id, ...data } = p.data;
  if (data.lawSchoolId) {
    const [s] = await getDb()
      .select({ id: lawSchools.id })
      .from(lawSchools)
      .where(eq(lawSchools.id, data.lawSchoolId))
      .limit(1);
    if (!s) return fail("That school was not found.", "not_found");
  }
  const res = await withUserScope(u.id, async (tx) => {
    if (data.applicationId) {
      // RLS hides other students' applications, so this also blocks attaching to one.
      const [a] = await tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.id, data.applicationId))
        .limit(1);
      if (!a) return { error: "That application was not found." } as const;
    }
    if (id) {
      const [row] = await tx
        .update(financialScenarios)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(financialScenarios.id, id))
        .returning({ id: financialScenarios.id });
      return row ? ({ id: row.id } as const) : ({ error: "Scenario not found." } as const);
    }
    const [row] = await tx
      .insert(financialScenarios)
      .values({ ...data, userId: u.id })
      .returning({ id: financialScenarios.id });
    return { id: row!.id } as const;
  });
  if ("error" in res) return fail(res.error!, "not_found");
  revalidatePath("/finances");
  return ok({ id: res.id });
}

export async function deleteScenario(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const deleted = await withUserScope(u.id, (tx) =>
    tx
      .delete(financialScenarios)
      .where(eq(financialScenarios.id, id))
      .returning({ id: financialScenarios.id }),
  );
  if (!deleted.length) return fail("Scenario not found.", "not_found");
  revalidatePath("/finances");
  return ok();
}
