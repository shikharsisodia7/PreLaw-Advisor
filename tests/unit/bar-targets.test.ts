import { describe, expect, it } from "vitest";
import {
  chooseBarTargets,
  MAX_BAR_TARGETS,
  normalizeBarCodes,
  sameBarCodes,
} from "@/lib/bar/targets";

describe("normalizeBarCodes", () => {
  it("keeps known NCBE codes only, upper-cased and unique", () => {
    expect(normalizeBarCodes(["ca, ny", "CA", "ZZ", ""])).toEqual(["CA", "NY"]);
    expect(normalizeBarCodes("dc")).toEqual(["DC"]);
    expect(normalizeBarCodes(undefined)).toEqual([]);
    expect(normalizeBarCodes(null)).toEqual([]);
  });

  it("caps the list", () => {
    const many = [
      "AL",
      "AK",
      "AZ",
      "AR",
      "CA",
      "CO",
      "CT",
      "DE",
      "DC",
      "FL",
      "GA",
      "HI",
      "ID",
      "IL",
    ];
    expect(normalizeBarCodes(many)).toHaveLength(MAX_BAR_TARGETS);
  });
});

describe("chooseBarTargets", () => {
  it("prefers the address, then saved targets, then profile states", () => {
    expect(chooseBarTargets({ url: "NY", saved: ["CA"], profileStates: ["TX"] })).toEqual({
      codes: ["NY"],
      source: "url",
    });
    expect(chooseBarTargets({ url: undefined, saved: ["CA"], profileStates: ["TX"] })).toEqual({
      codes: ["CA"],
      source: "saved",
    });
    expect(chooseBarTargets({ url: undefined, saved: [], profileStates: ["TX"] })).toEqual({
      codes: ["TX"],
      source: "profile",
    });
    expect(chooseBarTargets({ url: undefined, saved: null, profileStates: null })).toEqual({
      codes: [],
      source: "none",
    });
  });

  it("treats an explicit empty selection in the address as a choice", () => {
    expect(chooseBarTargets({ url: [], saved: ["CA"], profileStates: [] })).toEqual({
      codes: [],
      source: "url",
    });
  });

  it("ignores stored codes that are no longer in the catalog", () => {
    expect(chooseBarTargets({ url: undefined, saved: ["XX"], profileStates: ["WA"] }).source).toBe(
      "profile",
    );
  });
});

describe("sameBarCodes", () => {
  it("compares as sets", () => {
    expect(sameBarCodes(["CA", "NY"], ["NY", "CA"])).toBe(true);
    expect(sameBarCodes(["CA"], ["CA", "NY"])).toBe(false);
  });
});
