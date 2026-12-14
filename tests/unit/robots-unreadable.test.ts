import { afterEach, describe, expect, it, vi } from "vitest";
import { politeFetch } from "@/ingest/http";

afterEach(() => vi.unstubAllGlobals());

describe("an unreadable robots.txt", () => {
  it("refuses the page and says robots.txt could not be read, not that the site disallows it", async () => {
    const fetchMock = vi.fn(async () => {
      throw Object.assign(new TypeError("fetch failed"), {
        cause: { code: "SELF_SIGNED_CERT_IN_CHAIN" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await politeFetch("https://robots-unreadable.test/law/page.html", {
      respectRobots: true,
      retries: 0,
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe("robots_disallowed");
    expect(res.message).toBe(
      "Not fetched: robots.txt could not be fetched (SELF_SIGNED_CERT_IN_CHAIN)",
    );
    // Only robots.txt was requested; the page itself never was.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still reports a real disallow as one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("User-agent: *\nDisallow: /law/", { status: 200 })),
    );
    const res = await politeFetch("https://robots-disallow.test/law/page.html", {
      respectRobots: true,
      retries: 0,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toBe("Disallowed by robots.txt");
  });
});
