import { z } from "zod";
import { SAVED_SCHOLARSHIP_STATUSES } from "@/db/schema/scholarships";

const optText = (max: number) =>
  z
    .string()
    .max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A date-only value (YYYY-MM-DD) that is a real calendar day; empty means none. */
export const optDateOnly = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s?.trim() ? s.trim() : null))
  .refine((s) => {
    if (s === null) return true;
    if (!DATE.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number) as [number, number, number];
    const t = new Date(Date.UTC(y, m - 1, d));
    return (
      y >= 2000 &&
      y <= 2100 &&
      t.getUTCFullYear() === y &&
      t.getUTCMonth() === m - 1 &&
      t.getUTCDate() === d
    );
  }, "Use a real date (YYYY-MM-DD).");

/** Whole dollars, optional; "$5,000" and "5000" are both accepted. */
const optDollars = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s ? s.replace(/[$,\s]/g, "") : ""))
  .refine((s) => s === "" || /^\d{1,7}$/.test(s), "Enter whole dollars, e.g. 5000.")
  .transform((s) => (s === "" ? null : Number(s)))
  .refine((n) => n === null || n <= 1_000_000, "That amount is too large.");

export const savedScholarshipUpdateSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(SAVED_SCHOLARSHIP_STATUSES),
    notes: optText(2000),
    myDeadline: optDateOnly,
    awardAmountUsd: optDollars,
    awardNote: optText(500),
  })
  .transform((v) =>
    // An award amount belongs only to an awarded scholarship; it is cleared otherwise.
    v.status === "awarded" ? v : { ...v, awardAmountUsd: null, awardNote: null },
  );
export type SavedScholarshipUpdate = z.output<typeof savedScholarshipUpdateSchema>;

export const adminCheckSchema = z.object({
  id: z.string().uuid(),
  note: z
    .string()
    .trim()
    .min(3, "Add a short note about what you read.")
    .max(1000, "Keep the note under 1,000 characters."),
});
