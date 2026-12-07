import { afterEach, describe, expect, it, vi } from "vitest";

// .env.example lists optional variables with empty values. Copying it must not turn a default
// into an empty string (an empty API base, time zone or signing secret).
describe("empty optional environment variables fall back to defaults", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("ABA API base, time zone and user agent", async () => {
    vi.stubEnv("ABA_API_BASE", "");
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_TIME_ZONE", "");
    vi.stubEnv("CRAWLER_USER_AGENT", "");
    vi.resetModules();
    const { ABA_API_BASE } = await import("@/ingest/aba/api");
    const { DEFAULT_TIME_ZONE } = await import("@/lib/deadlines");
    const { USER_AGENT } = await import("@/ingest/http");
    expect(ABA_API_BASE).toBe("https://backend.abarequireddisclosures.org/api");
    expect(DEFAULT_TIME_ZONE).toBe("America/Los_Angeles");
    expect(USER_AGENT).toMatch(/PreLawAdvisorBot/);
  });

  it("document size limit", async () => {
    vi.stubEnv("DOCUMENT_MAX_BYTES", "");
    vi.resetModules();
    const { MAX_DOCUMENT_BYTES } = await import("@/lib/storage");
    expect(MAX_DOCUMENT_BYTES).toBe(4 * 1024 * 1024);
  });
});
