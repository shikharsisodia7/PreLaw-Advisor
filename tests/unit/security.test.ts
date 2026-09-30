import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { clientIp } from "@/lib/client-ip";

describe("safeRedirectPath", () => {
  it("keeps ordinary same-site paths", () => {
    expect(safeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath("/schools?state=CA#top")).toBe("/schools?state=CA#top");
  });

  it("refuses absolute, protocol-relative and scheme URLs", () => {
    for (const bad of [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "javascript:alert(1)",
      "/https://evil.com",
    ])
      expect(safeRedirectPath(bad)).toBe("/dashboard");
  });

  it("refuses paths that normalize into another host", () => {
    for (const bad of [
      "/..//evil.com",
      "/.//evil.com",
      "/a/..//evil.com",
      "/%2e%2e//evil.com",
      "/x/../..//evil.com",
    ])
      expect(safeRedirectPath(bad)).toBe("/dashboard");
  });

  it("refuses control characters and uses the given fallback", () => {
    expect(safeRedirectPath("/a\nb", "/home")).toBe("/home");
    expect(safeRedirectPath(undefined, "/home")).toBe("/home");
  });
});

describe("clientIp", () => {
  const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  it("prefers the platform headers over a client-supplied one", () => {
    expect(clientIp(h({ "x-vercel-forwarded-for": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }))).toBe(
      "1.1.1.1",
    );
    expect(clientIp(h({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "9.9.9.9" }))).toBe("2.2.2.2");
    expect(clientIp(h({ "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("3.3.3.3");
    expect(clientIp(h({}))).toBe("unknown");
  });
});
