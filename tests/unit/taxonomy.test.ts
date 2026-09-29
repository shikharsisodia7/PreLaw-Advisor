import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  cipLevel,
  cipParent,
  cleanCipTitle,
  MAJOR_ALIASES,
  majorLabel,
  NON_DEGREE_SERIES,
  normalizeMajor,
  parseCipCsv,
  parseCsvLine,
  rankMajorMatches,
} from "@/lib/taxonomy/cip";
import {
  AREA_SOURCES,
  buildAreaIndex,
  normalizeAreaName,
  PRACTICE_AREAS,
  resolveArea,
  validateCatalog,
  type AreaSeed,
} from "@/lib/taxonomy/practice-areas";
import {
  findDegreePairings,
  normalizeDegreePairing,
  PROGRAM_CATEGORIES,
  PROGRAM_TYPES,
  programType,
} from "@/lib/taxonomy/program-types";
import { EVIDENCE_KINDS, matchAreas } from "@/lib/taxonomy/area-match";
import {
  CAREER_SETTING_KEYS,
  CAREER_SETTINGS,
  LEGACY_CAREER_INTERESTS,
  migrateLegacyCareerInterests,
} from "@/lib/taxonomy/career-settings";
import { buildMajorRows, legacyFormatPreference } from "@/lib/taxonomy/profile";
import { findAreaInText, parseSearchQuery } from "@/lib/search-parse";

const cipCsv = fs.readFileSync(
  path.resolve(import.meta.dirname, "../fixtures/cip2020-sample.csv"),
  "utf8",
);

describe("CIP major normalization", () => {
  it("reads the official file's quoted fields and code notation", () => {
    expect(parseCsvLine('="45",="45.1001","New",no,"A, B ""c"".","x"')).toEqual([
      "45",
      "45.1001",
      "New",
      "no",
      'A, B "c".',
      "x",
    ]);
  });

  it("imports active codes and skips codes the edition moved or reserved", () => {
    const { rows, skipped, problems } = parseCipCsv(cipCsv);
    const codes = rows.map((r) => r.code);
    expect(codes).toContain("45.1001");
    expect(codes).toContain("01.1004");
    expect(codes).not.toContain("01.0309"); // moved to 01.1004
    expect(codes).not.toContain("21"); // reserved for another agency
    expect(skipped).toBe(2);
    expect(problems).toEqual([]);
  });

  it("builds the three-level hierarchy", () => {
    const by = new Map(parseCipCsv(cipCsv).rows.map((r) => [r.code, r]));
    expect(by.get("45")).toMatchObject({ level: 2, parentCode: null, title: "Social Sciences" });
    expect(by.get("45.10")).toMatchObject({ level: 4, parentCode: "45" });
    expect(by.get("45.1001")).toMatchObject({
      level: 6,
      parentCode: "45.10",
      seriesCode: "45",
      title: "Political Science and Government, General",
    });
    expect(cipLevel("45.1")).toBeNull();
    expect(cipParent("45")).toBeNull();
  });

  it("puts parents before children so they can be inserted in order", () => {
    const rows = parseCipCsv(cipCsv).rows;
    const seen = new Set<string>();
    for (const r of rows) {
      if (r.parentCode) expect(seen.has(r.parentCode)).toBe(true);
      seen.add(r.code);
    }
  });

  it("title-cases series names printed in capitals and leaves others alone", () => {
    expect(cleanCipTitle("LEGAL PROFESSIONS AND STUDIES.")).toBe("Legal Professions and Studies");
    expect(cleanCipTitle("Pre-Law Studies.")).toBe("Pre-Law Studies");
  });

  it("refuses a file with an unexpected header", () => {
    const r = parseCipCsv("a,b,c\n1,2,3\n");
    expect(r.rows).toEqual([]);
    expect(r.problems[0]).toMatch(/Unexpected header/);
  });

  it("normalizes wording for exact matching only", () => {
    expect(normalizeMajor("Political Science & Government, General")).toBe(
      "political science and government",
    );
    expect(normalizeMajor("Poli Sci")).not.toBe(normalizeMajor("Political Science"));
  });

  it("keeps aliases pointed at six-digit programs in degree-granting series", () => {
    for (const code of Object.keys(MAJOR_ALIASES)) {
      expect(cipLevel(code)).toBe(6);
      expect(NON_DEGREE_SERIES.has(code.slice(0, 2))).toBe(false);
    }
  });
});

describe("major search ranking", () => {
  const candidates = [
    { code: "45.1002", title: "American Government and Politics (United States)", level: 6 },
    { code: "45.10", title: "Political Science and Government", level: 4 },
    { code: "45.1001", title: "Political Science and Government, General", level: 6 },
    { code: "45.0601", title: "Economics, General", level: 6 },
  ];
  it("puts an alias match first", () => {
    const ranked = rankMajorMatches("poli sci", [
      ...candidates,
      {
        code: "45.1001",
        title: "Political Science and Government, General",
        level: 6,
        alias: "Poli Sci",
      },
    ]);
    expect(ranked[0]!.code).toBe("45.1001");
    expect(ranked.filter((r) => r.code === "45.1001")).toHaveLength(1);
  });
  it("prefers the program over its grouping for the same words", () => {
    const ranked = rankMajorMatches("political science", candidates);
    expect(ranked[0]!.code).toBe("45.1001");
  });
  it("shows the applicant's own wording beside a CIP title when they differ", () => {
    expect(majorLabel({ cipTitle: "Economics, General", customName: "Political Economy" })).toBe(
      "Economics, General (“Political Economy”)",
    );
    // Wording that only drops "General" adds nothing, so the title stands alone.
    expect(majorLabel({ cipTitle: "Economics, General", customName: "Economics" })).toBe(
      "Economics, General",
    );
    expect(majorLabel({ customName: "Peace Studies" })).toBe("Peace Studies");
    expect(majorLabel({})).toBe("Not specified");
  });
});

describe("applicant profile majors", () => {
  const titles = new Map([["45.1001", "Political Science and Government, General"]]);
  it("keeps a custom major in the applicant's words", () => {
    const rows = buildMajorRows(
      [{ kind: "primary_major", text: "Law, Letters and Society", code: "" }],
      titles,
    );
    expect(rows).toEqual([
      {
        kind: "primary_major",
        cipCode: null,
        customName: "Law, Letters and Society",
        originalText: null,
        position: 0,
      },
    ]);
  });
  it("drops a code that is not in the taxonomy instead of trusting it", () => {
    const rows = buildMajorRows(
      [{ kind: "primary_major", text: "History", code: "99.9999" }],
      titles,
    );
    expect(rows[0]).toMatchObject({ cipCode: null, customName: "History" });
  });
  it("stores no custom name when the text is the CIP title", () => {
    const rows = buildMajorRows(
      [
        {
          kind: "primary_major",
          text: "Political Science and Government, General",
          code: "45.1001",
        },
      ],
      titles,
    );
    expect(rows[0]).toMatchObject({ cipCode: "45.1001", customName: null });
  });
  it("preserves what the applicant originally typed", () => {
    const rows = buildMajorRows(
      [
        {
          kind: "primary_major",
          text: "Political Science and Government, General",
          code: "45.1001",
        },
      ],
      titles,
      [{ kind: "primary_major", position: 0, customName: "poli sci", originalText: "poli sci" }],
    );
    expect(rows[0]!.originalText).toBe("poli sci");
  });
  it("skips blanks, removes duplicates and enforces limits", () => {
    const rows = buildMajorRows(
      [
        { kind: "primary_major", text: "", code: "" },
        { kind: "minor", text: "Music", code: "" },
        { kind: "minor", text: "music", code: "" },
        { kind: "minor", text: "Dance", code: "" },
        { kind: "minor", text: "Film", code: "" },
        { kind: "minor", text: "Art", code: "" },
      ],
      titles,
    );
    expect(rows.map((r) => r.customName)).toEqual(["Music", "Dance", "Film"]);
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2]);
  });
  it("maps format preferences to the older single-value column", () => {
    expect(legacyFormatPreference(["full_time", "part_time"])).toBe("either");
    expect(legacyFormatPreference(["distance"])).toBeNull();
    expect(legacyFormatPreference(["part_time", "distance"])).toBe("part_time");
  });
});

describe("career settings are separate from areas of law", () => {
  it("maps every legacy checklist value to a setting", () => {
    for (const k of Object.values(LEGACY_CAREER_INTERESTS))
      expect(CAREER_SETTING_KEYS.has(k)).toBe(true);
    expect(migrateLegacyCareerInterests(["Big Law", "Policy", "Something else"])).toEqual([
      "large_firm",
      "policy",
    ]);
  });
  it("shares no name with the area catalog", () => {
    const areaNames = new Set(PRACTICE_AREAS.map((a) => normalizeAreaName(a.name)));
    for (const s of CAREER_SETTINGS) {
      expect(areaNames.has(normalizeAreaName(s.label))).toBe(false);
      expect(resolveArea(s.label)).toBeNull();
    }
  });
  it("never offers an area of law as a setting", () => {
    expect(CAREER_SETTING_KEYS.has("corporate_law")).toBe(false);
    expect(resolveArea("Corporate Law")).toBe("business-corporate-law");
  });
});

describe("practice-area catalog", () => {
  it("is structurally valid", () => {
    expect(validateCatalog()).toEqual([]);
  });
  it("gives every area a source with a usable URL", () => {
    for (const a of PRACTICE_AREAS) {
      expect(a.sources.length).toBeGreaterThan(0);
      for (const k of a.sources) expect(AREA_SOURCES[k].url).toMatch(/^https:\/\//);
    }
  });
  it("nests subareas one level deep", () => {
    const by = new Map(PRACTICE_AREAS.map((a) => [a.slug, a]));
    expect(by.get("patent-law")!.parent).toBe("intellectual-property");
    expect(by.get("artificial-intelligence-law")!.parent).toBe("technology-law");
    expect(by.get("mergers-acquisitions")!.parent).toBe("business-corporate-law");
    for (const a of PRACTICE_AREAS) if (a.parent) expect(by.get(a.parent)!.parent).toBeUndefined();
  });
  it("never calls an area a major, a ranking or the best", () => {
    for (const a of PRACTICE_AREAS) {
      const text = `${a.name} ${a.short} ${a.overview}`;
      expect(text).not.toMatch(/\b(best|top-ranked|ranked|leading school|major)\b/i);
    }
  });
  it("reports catalog problems instead of accepting them", () => {
    const base: AreaSeed = {
      slug: "a",
      name: "Alpha Law",
      short: "x",
      overview: "x",
      work: [],
      settings: [],
      sources: ["lsac"],
    };
    expect(validateCatalog([base, { ...base }])).toContain("Duplicate slug a");
    expect(validateCatalog([{ ...base, parent: "missing" }])[0]).toMatch(/unknown parent/);
    expect(validateCatalog([{ ...base, sources: [] }])).toContain("a has no source");
    expect(validateCatalog([{ ...base, related: ["a"] }])).toContain("a relates to itself");
  });
});

describe("practice-area alias normalization", () => {
  it("resolves names and aliases regardless of case, punctuation and the word law", () => {
    expect(resolveArea("IP")).toBe("intellectual-property");
    expect(resolveArea("intellectual property law")).toBe("intellectual-property");
    expect(resolveArea("Trusts & Estates")).toBe("trusts-estates");
    expect(resolveArea("M&A")).toBe("mergers-acquisitions");
    expect(resolveArea("Privacy")).toBe("data-privacy-law");
    expect(resolveArea("federal indian law")).toBe("native-american-tribal-law");
  });
  it("returns null for anything not in the catalog", () => {
    expect(resolveArea("underwater basket weaving")).toBeNull();
    expect(resolveArea("")).toBeNull();
  });
  it("refuses two areas claiming the same alias", () => {
    const a: AreaSeed = {
      slug: "a",
      name: "Alpha",
      short: "",
      overview: "",
      work: [],
      settings: [],
      sources: ["lsac"],
      aliases: ["Shared"],
    };
    expect(() => buildAreaIndex([a, { ...a, slug: "b", name: "Beta" }])).toThrow(/claimed by both/);
  });
});

describe("program taxonomy", () => {
  it("keeps degree types apart from areas of law", () => {
    for (const t of PROGRAM_TYPES) {
      expect(PROGRAM_CATEGORIES[t.category]).toBeDefined();
      expect(resolveArea(t.name)).toBeNull();
    }
  });
  it("never says the ABA accredits a non-J.D. program", () => {
    for (const key of ["llm", "sjd_jsd", "masters_legal_studies"]) {
      const t = programType(key)!;
      expect(t.abaRelationship).toMatch(/does not approve or accredit/);
      expect(t.abaRelationship).toMatch(/acquiescence/);
    }
    for (const t of PROGRAM_TYPES.filter((x) => x.category !== "jd_format"))
      expect(t.abaRelationship).not.toMatch(/ABA[- ]accredited|approves law schools/i);
  });
  it("normalizes joint-degree pairings", () => {
    expect(normalizeDegreePairing("JD/MBA")).toBe("J.D./M.B.A.");
    expect(normalizeDegreePairing("J.D.-M.P.H.")).toBe("J.D./M.P.H.");
    expect(normalizeDegreePairing("MSW/JD")).toBe("J.D./M.S.W.");
    expect(normalizeDegreePairing("J.D. / Ph.D. in Philosophy")).toBe("J.D./Ph.D.");
    expect(normalizeDegreePairing("B.A./J.D.")).toBe("B.A./J.D.");
  });
  it("never invents a pairing from an unknown degree", () => {
    expect(normalizeDegreePairing("JD/XYZ")).toBeNull();
    expect(normalizeDegreePairing("Joint degrees")).toBeNull();
    expect(findDegreePairings("JD/MBA and JD/MPP").map((p) => p.pairing)).toEqual([
      "J.D./M.B.A.",
      "J.D./M.P.P.",
    ]);
  });
});

describe("school ↔ practice-area matching proposes, never decides", () => {
  const slugs = (name: string, kind = "clinic") => matchAreas(name, kind).map((m) => m.slug);
  it("matches a program on its own name", () => {
    expect(slugs("Immigration Law Clinic")).toEqual(["immigration-law"]);
    expect(slugs("Environmental Law & Policy Clinic")).toContain("environmental-law");
    expect(slugs("Certificate in Health Law", "certificate")).toEqual(["health-law"]);
  });
  it("prefers the subarea when a parent also matches", () => {
    const s = slugs("Intellectual Property and Patent Clinic");
    expect(s).toContain("patent-law");
    expect(s).not.toContain("intellectual-property");
  });
  it("matches whole words only", () => {
    expect(slugs("Taxonomy Research Center", "center_institute")).toEqual([]);
    expect(slugs("Smart Lawyering Clinic")).toEqual([]);
  });
  it("ignores program types that are not evidence", () => {
    for (const kind of ["journal", "llm", "joint_degree", "moot_court", "masters_legal_studies"]) {
      expect(EVIDENCE_KINDS.has(kind)).toBe(false);
      expect(matchAreas("Journal of Environmental Law", kind)).toEqual([]);
    }
  });
  it("marks a loose single-word match as low confidence", () => {
    const [m] = matchAreas("Asylum Clinic", "clinic");
    expect(m).toMatchObject({ slug: "immigration-law" });
    expect(m!.confidence).toBeLessThan(0.7);
  });
  it("proposes nothing from wording that review found too general", () => {
    expect(slugs("Center for Innovation", "center_institute")).toEqual([]);
    expect(slugs("Veterans Advocacy Clinic")).not.toContain("trial-advocacy");
    expect(slugs("Community Development Clinic")).toEqual([]);
    expect(slugs("Center for Social Justice", "center_institute")).toEqual([]);
    expect(slugs("Trial Advocacy Certificate", "certificate")).toEqual(["trial-advocacy"]);
  });
  it("reads a term in its context", () => {
    expect(slugs("Intellectual Property Law Clinic")).toEqual(["intellectual-property"]);
    expect(slugs("Trademark Prosecution Clinic")).not.toContain("criminal-prosecution");
    expect(slugs("Real Property Law Concentration", "concentration")).toEqual(["real-estate-law"]);
  });
  it("returns nothing for a name that names no area", () => {
    expect(slugs("Legal Writing Center", "center_institute")).toEqual([]);
  });
});

describe("search understands areas, program types and joint degrees", () => {
  it("finds an area of law in free text", () => {
    expect(findAreaInText("privacy law")?.slug).toBe("data-privacy-law");
    expect(findAreaInText("schools with technology law")?.slug).toBe("technology-law");
    expect(findAreaInText("nothing here")).toBeNull();
  });
  it("turns example queries into inspectable filters", () => {
    expect(parseSearchQuery("privacy law").filters).toMatchObject({ area: "data-privacy-law" });
    expect(parseSearchQuery("JD MBA").filters).toMatchObject({ pairing: "J.D./M.B.A." });
    expect(parseSearchQuery("California part time").filters).toMatchObject({
      states: ["CA"],
      partTime: true,
    });
    expect(parseSearchQuery("environmental clinic").filters).toMatchObject({
      area: "environmental-law",
      programKind: "clinic",
    });
    expect(parseSearchQuery("public interest programs").filters).toMatchObject({
      area: "public-interest-law",
    });
  });
  it("does not mistake a public-interest query for a public university", () => {
    expect(parseSearchQuery("public interest programs").filters.type).toBeUndefined();
  });
  it("shows every translation it made", () => {
    const r = parseSearchQuery("technology law certificate in New York");
    expect(r.chips.map((c) => c.key).sort()).toEqual(["area", "programKind", "states"]);
  });
  it("leaves unrecognised words as plain text search", () => {
    const r = parseSearchQuery("Georgetown");
    expect(r.chips).toEqual([]);
    expect(r.filters.q).toBe("georgetown");
  });
});
