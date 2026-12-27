import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  VERSION_CHECK_MS,
  clearPublicCache,
  decodeCached,
  encodeCached,
  publicCached,
} from "@/lib/public-cache";

const version = vi.hoisted(() => ({ value: "1" as string | null, reads: 0, fail: false }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/public-data-version", () => ({
  readPublicDataVersion: async () => {
    version.reads++;
    if (version.fail) throw new Error("quota exceeded");
    return version.value;
  },
  bumpPublicDataVersion: async () => true,
}));
import { packSnapshotBytes, unpackSnapshotBytes } from "@/ingest/snapshot-bytes";

describe("public data cache encoding", () => {
  it("round-trips Dates, Maps and Sets, including nested ones", () => {
    const value = {
      at: new Date("2026-12-01T10:00:00.000Z"),
      sources: new Map([
        ["admissions", { title: "509", retrievedAt: new Date("2026-01-02T00:00:00.000Z") }],
      ]),
      years: new Set([2024, 2025]),
      rows: [{ n: 1, s: "3.5", missing: null }],
    };
    const back = decodeCached<typeof value>(encodeCached(value));
    expect(back.at).toBeInstanceOf(Date);
    expect(back.at.toISOString()).toBe("2026-12-01T10:00:00.000Z");
    expect(back.sources).toBeInstanceOf(Map);
    expect(back.sources.get("admissions")!.retrievedAt).toBeInstanceOf(Date);
    expect(back.years).toEqual(new Set([2024, 2025]));
    expect(back.rows).toEqual([{ n: 1, s: "3.5", missing: null }]);
  });

  it("keeps null and a top-level Date", () => {
    expect(decodeCached(encodeCached(null))).toBeNull();
    expect(decodeCached<Date>(encodeCached(new Date(0))).getTime()).toBe(0);
  });
});

describe("publicCached outside the Next.js server", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("calls the loader directly, so scripts and tests read the database", async () => {
    vi.stubEnv("NEXT_RUNTIME", "");
    const load = vi.fn(async (id: string) => ({ id, at: new Date(5) }));
    const cached = publicCached("test.direct", load);
    await expect(cached("a")).resolves.toEqual({ id: "a", at: new Date(5) });
    expect(load).toHaveBeenCalledWith("a");
  });
});

describe("publicCached inside the Next.js server", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.useFakeTimers();
    clearPublicCache();
    Object.assign(version, { value: "1", reads: 0, fail: false });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("reads the database once per argument list and hands each caller its own copy", async () => {
    const load = vi.fn(async (slug: string) => ({ slug, years: [2024, 2025] }));
    const get = publicCached("test.copy", load);
    const first = await get("yale");
    first.years.push(1999);
    expect(await get("yale")).toEqual({ slug: "yale", years: [2024, 2025] });
    await get("duke");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one load between concurrent callers", async () => {
    const load = vi.fn(async () => 7);
    const get = publicCached("test.concurrent", load);
    expect(await Promise.all([get(), get(), get()])).toEqual([7, 7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("drops entries when another instance bumps the version, checking at most every 30 seconds", async () => {
    let n = 0;
    const get = publicCached("test.version", async () => ++n);
    expect(await get()).toBe(1);
    version.value = "2";
    expect(await get()).toBe(1);
    expect(version.reads).toBe(1);
    vi.advanceTimersByTime(VERSION_CHECK_MS);
    expect(await get()).toBe(2);
    expect(version.reads).toBe(2);
  });

  it("expires entries after their time to live", async () => {
    let n = 0;
    const get = publicCached("test.ttl", async () => ++n, 60);
    expect(await get()).toBe(1);
    vi.advanceTimersByTime(59_000);
    expect(await get()).toBe(1);
    vi.advanceTimersByTime(2_000);
    expect(await get()).toBe(2);
  });

  it("keeps serving the last good value while the database is unreachable", async () => {
    let fail = false;
    const get = publicCached(
      "test.outage",
      async () => {
        if (fail) throw new Error("quota exceeded");
        return "cached";
      },
      60,
    );
    expect(await get()).toBe("cached");
    fail = true;
    version.fail = true;
    vi.advanceTimersByTime(61_000);
    expect(await get()).toBe("cached");
    await expect(
      publicCached("test.never-loaded", async () => {
        throw new Error("quota exceeded");
      })(),
    ).rejects.toThrow("quota exceeded");
  });
});

describe("snapshot byte packing", () => {
  it("compresses text pages and restores them exactly", () => {
    const html = Buffer.from(`<html>${"<p>Deadline: March 1</p>".repeat(500)}</html>`);
    const packed = packSnapshotBytes(html, "text/html; charset=utf-8");
    expect(packed.length).toBeLessThan(html.length / 10);
    expect(unpackSnapshotBytes(packed).equals(html)).toBe(true);
  });

  it("stores binary files as fetched and reads older plain rows unchanged", () => {
    const pdf = Buffer.from("%PDF-1.7 ...");
    expect(packSnapshotBytes(pdf, "application/pdf")).toBe(pdf);
    expect(unpackSnapshotBytes(pdf)).toBe(pdf);
    expect(unpackSnapshotBytes(Buffer.from("<html></html>")).toString()).toBe("<html></html>");
    expect(unpackSnapshotBytes(null)).toBeNull();
  });
});
