/**
 * Reads what one AI Gateway call cost from the provider metadata the AI SDK returns. The
 * gateway reports `cost` (USD, sent as a string) and a `generationId`. Anything missing or
 * malformed is stored as null, never as 0.
 */
export type AdvisorUsageFacts = {
  costUsd: string | null;
  generationId: string | null;
};

const DECIMAL = /^\d+(?:\.\d+)?$/;

export function gatewayUsageFacts(providerMetadata: unknown): AdvisorUsageFacts {
  const gateway =
    providerMetadata && typeof providerMetadata === "object"
      ? (providerMetadata as Record<string, unknown>).gateway
      : undefined;
  if (!gateway || typeof gateway !== "object") return { costUsd: null, generationId: null };
  const g = gateway as Record<string, unknown>;
  let cost: string | null = null;
  if (typeof g.cost === "number" && Number.isFinite(g.cost) && g.cost >= 0) cost = String(g.cost);
  else if (typeof g.cost === "string" && DECIMAL.test(g.cost.trim())) cost = g.cost.trim();
  const id = typeof g.generationId === "string" && g.generationId ? g.generationId : null;
  return { costUsd: cost, generationId: id };
}

/** A whole token count, or null when the provider did not report one. */
export function tokenCount(n: unknown): number | null {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
}
