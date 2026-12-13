import { describe, expect, it } from "vitest";
import { gatewayUsageFacts, tokenCount } from "@/lib/advisor/usage";

describe("gatewayUsageFacts", () => {
  it("reads the gateway cost and generation id", () => {
    expect(gatewayUsageFacts({ gateway: { cost: "0.00012345", generationId: "gen_abc" } })).toEqual(
      { costUsd: "0.00012345", generationId: "gen_abc" },
    );
    expect(gatewayUsageFacts({ gateway: { cost: 0.0002 } })).toEqual({
      costUsd: "0.0002",
      generationId: null,
    });
  });

  it("stores nothing rather than 0 when the cost is missing or malformed", () => {
    expect(gatewayUsageFacts(undefined)).toEqual({ costUsd: null, generationId: null });
    expect(gatewayUsageFacts({ openai: {} })).toEqual({ costUsd: null, generationId: null });
    expect(gatewayUsageFacts({ gateway: { cost: "free" } }).costUsd).toBeNull();
    expect(gatewayUsageFacts({ gateway: { cost: -1 } }).costUsd).toBeNull();
    expect(gatewayUsageFacts({ gateway: { cost: Number.NaN } }).costUsd).toBeNull();
  });
});

describe("tokenCount", () => {
  it("keeps whole non-negative counts only", () => {
    expect(tokenCount(120)).toBe(120);
    expect(tokenCount(0)).toBe(0);
    expect(tokenCount(undefined)).toBeNull();
    expect(tokenCount(1.5)).toBeNull();
    expect(tokenCount(-3)).toBeNull();
  });
});
