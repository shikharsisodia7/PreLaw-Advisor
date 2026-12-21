import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isQuotaExceeded } from "@/lib/db/quota";

describe("isQuotaExceeded", () => {
  it("recognises the SQLSTATE and the message, also when wrapped", () => {
    expect(isQuotaExceeded({ code: "53000" })).toBe(true);
    expect(
      isQuotaExceeded(new Error("Your account or project has exceeded the compute time quota.")),
    ).toBe(true);
    expect(isQuotaExceeded(new Error("Failed query: select 1", { cause: { code: "53000" } }))).toBe(
      true,
    );
  });

  it("leaves other errors alone", () => {
    expect(isQuotaExceeded(new Error("connect ECONNREFUSED"))).toBe(false);
    expect(isQuotaExceeded({ code: "28P01" })).toBe(false);
    expect(isQuotaExceeded("53000")).toBe(false);
    expect(isQuotaExceeded(null)).toBe(false);
  });
});

describe("scheduled data workflows", () => {
  for (const file of ["data-jobs.yml", "data-refresh.yml"]) {
    it(`${file} checks the database before running and skips only when it is unreachable`, () => {
      const wf = fs.readFileSync(path.join(process.cwd(), ".github/workflows", file), "utf8");
      const checkAt = wf.indexOf("npx tsx scripts/db/check-reachable.ts");
      expect(checkAt).toBeGreaterThan(wf.indexOf("npm ci"));
      // Every step after the check is gated on it.
      const after = wf.slice(checkAt);
      const gates = [...after.matchAll(/^\s+if: (.+)$/gm)].map((m) => m[1]);
      expect(gates.length).toBeGreaterThan(0);
      for (const g of gates) expect(g).toContain("steps.db.outputs.reachable == 'true'");
    });
  }
});
