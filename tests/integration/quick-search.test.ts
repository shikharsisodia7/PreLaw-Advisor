import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { lawSchoolAliases, lawSchools } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { createSchool } from "./helpers";

// The route reads the caller's address from the request headers; each test sets its own.
const ip = vi.hoisted(() => ({ current: "203.0.113.1" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": ip.current }),
}));

const { GET } = await import("@/app/api/quick-search/route");

type Body = {
  schools: { slug: string; name: string }[];
  areas: unknown[];
  careers: unknown[];
  error?: string;
};

const search = async (q: string) => {
  const res = await GET(
    new Request(`http://localhost/api/quick-search?q=${encodeURIComponent(q)}`),
  );
  return { status: res.status, headers: res.headers, body: (await res.json()) as Body };
};

/** A token no real school, area or career contains, so other fixtures cannot leak in. */
const TOKEN = "Qzxv";

async function named(name: string, opts: { city?: string; inactive?: boolean } = {}) {
  const s = await createSchool();
  await getDb()
    .update(lawSchools)
    .set({
      name,
      city: opts.city ?? "Test City",
      ...(opts.inactive ? { directoryStatus: "inactive" as const } : {}),
    })
    .where(eq(lawSchools.id, s.id));
  return { ...s, name };
}

let prefixB: Awaited<ReturnType<typeof named>>;
let prefixA: Awaited<ReturnType<typeof named>>;
let inside: Awaited<ReturnType<typeof named>>;
let byCity: Awaited<ReturnType<typeof named>>;
let byAlias: Awaited<ReturnType<typeof named>>;

beforeAll(async () => {
  await getDb().execute(sql`delete from rate_limits where key like 'quick-search:%'`);
  // Inserted out of order on purpose: ranking must not depend on insertion order.
  inside = await named(`Aardvark ${TOKEN} College of Law`);
  prefixB = await named(`${TOKEN} Valley School of Law`);
  prefixA = await named(`${TOKEN} Harbor Law School`);
  byCity = await named("Abacus Law School", { city: `${TOKEN}ville` });
  byAlias = await named("Abbot Law School");
  await getDb()
    .insert(lawSchoolAliases)
    .values({
      lawSchoolId: byAlias.id,
      alias: `${TOKEN} Law`,
      normalized: `${TOKEN.toLowerCase()} law`,
      source: "test",
    });
  await named(`${TOKEN} Closed School of Law`, { inactive: true });
});

afterAll(async () => {
  await getDb().execute(sql`delete from rate_limits where key like 'quick-search:%'`);
  await getPool().end();
});

describe("quick search ranking", () => {
  it("lists names that start with the text first, then other matches by name", async () => {
    ip.current = "203.0.113.10";
    const { status, body } = await search(TOKEN.toLowerCase());
    expect(status).toBe(200);
    expect(body.schools.map((s) => s.name)).toEqual([
      prefixA.name,
      prefixB.name,
      inside.name,
      byCity.name,
      byAlias.name,
    ]);
  });

  it("leaves out schools that are not active in the directory", async () => {
    ip.current = "203.0.113.11";
    const { body } = await search(`${TOKEN} Closed`);
    expect(body.schools).toEqual([]);
  });

  it("caps schools at six and treats LIKE wildcards literally", async () => {
    ip.current = "203.0.113.12";
    for (let i = 0; i < 5; i++) await named(`${TOKEN} Extra ${i} Law School`);
    const { body } = await search(TOKEN);
    expect(body.schools).toHaveLength(6);
    const wild = await search("%_%");
    expect(wild.body.schools).toEqual([]);
  });

  it("returns nothing for fewer than two characters without counting against the limit", async () => {
    ip.current = "203.0.113.13";
    const { status, body } = await search("q");
    expect(status).toBe(200);
    expect(body).toEqual({ schools: [], areas: [], careers: [] });
    const [row] = (
      await getDb().execute<{ n: number }>(
        sql`select count(*)::int as n from rate_limits where key = ${"quick-search:203.0.113.13"}`,
      )
    ).rows;
    expect(row?.n).toBe(0);
  });
});

describe("quick search rate limit", () => {
  it("allows 90 searches a minute per address, then answers 429 with Retry-After", async () => {
    ip.current = "203.0.113.20";
    for (let i = 0; i < 90; i++) expect((await search(TOKEN)).status).toBe(200);
    const blocked = await search(TOKEN);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(blocked.body.schools).toEqual([]);
    expect(blocked.body.error).toMatch(/Too many searches/);
    // Another address is counted separately.
    ip.current = "203.0.113.21";
    expect((await search(TOKEN)).status).toBe(200);
  });
});
