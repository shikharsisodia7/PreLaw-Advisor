import { afterAll, describe, expect, it } from "vitest";
import { getDb, getPool } from "@/lib/db/client";
import { bumpPublicDataVersion, readPublicDataVersion } from "@/lib/public-data-version";

afterAll(async () => {
  await getPool().end();
});

describe("public data version", () => {
  it("starts with one row and goes up by one on each bump", async () => {
    const before = await readPublicDataVersion(getDb());
    expect(before).not.toBeNull();
    expect(await bumpPublicDataVersion(getDb())).toBe(true);
    expect(await bumpPublicDataVersion(getDb())).toBe(true);
    expect(Number(await readPublicDataVersion(getDb()))).toBe(Number(before) + 2);
  });
});
