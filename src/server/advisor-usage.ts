import "server-only";
import { getDb } from "@/lib/db/client";
import { advisorUsage } from "@/db/schema";

export type AdvisorUsageRow = {
  model: string;
  outcome: "answered" | "withheld" | "failed";
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: string | null;
  generationId: string | null;
};

/**
 * Records one advisor model call. Best effort: a failed write is logged and never changes
 * the answer the student sees. The row holds no user id and no question or answer text.
 */
export async function recordAdvisorUsage(row: AdvisorUsageRow): Promise<void> {
  try {
    await getDb().insert(advisorUsage).values(row);
  } catch (err) {
    console.error("Advisor usage not recorded", err instanceof Error ? err.message : "unknown");
  }
}
