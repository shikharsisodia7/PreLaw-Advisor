import { describe, expect, it } from "vitest";
import {
  citedPassages,
  evidenceOnPage,
  portableFields,
  portableKey,
  refsIn,
  replayOrder,
  resolveFields,
  type PortableDecision,
  type PortableRef,
  type RefLookup,
} from "@/server/review-replay";

const SCHOOL = "11111111-1111-1111-1111-111111111111";
const CYCLE = "22222222-2222-2222-2222-222222222222";
const PROGRAM = "33333333-3333-3333-3333-333333333333";
const AREA = "44444444-4444-4444-4444-444444444444";
const ROW = "55555555-5555-5555-5555-555555555555";

const lookup: RefLookup = {
  school: new Map([[SCHOOL, "example-law"]]),
  cycle: new Map([[CYCLE, "2026-2027"]]),
  program: new Map([[PROGRAM, ["example-law", "clinic", "Intellectual Property Clinic"]]]),
  area: new Map([[AREA, "intellectual-property"]]),
};

describe("portable review decisions", () => {
  it("names records by natural identifiers instead of database ids", () => {
    expect(
      portableKey(
        "application_deadlines",
        { lawSchoolId: SCHOOL, cycleId: CYCLE, track: "full_time", kind: "regular", label: "X" },
        lookup,
      ),
    ).toEqual({
      lawSchoolId: { $school: "example-law" },
      cycleId: { $cycle: "2026-2027" },
      track: "full_time",
      kind: "regular",
      label: "X",
    });
    expect(
      portableKey(
        "program_practice_area_links",
        { programId: PROGRAM, practiceAreaId: AREA },
        lookup,
      ),
    ).toEqual({
      programId: { $program: ["example-law", "clinic", "Intellectual Property Clinic"] },
      practiceAreaId: { $area: "intellectual-property" },
    });
  });

  it("drops the row id of a field-level candidate but keeps a school's own id", () => {
    expect(
      portableKey(
        "admissions_requirements",
        { lawSchoolId: SCHOOL, cycleId: CYCLE, track: "full_time", id: ROW },
        lookup,
      ),
    ).not.toHaveProperty("id");
    expect(portableKey("law_schools", { id: SCHOOL }, lookup)).toEqual({
      id: { $school: "example-law" },
    });
  });

  it("refuses to export an id it cannot name", () => {
    expect(() => portableFields({ lawSchoolId: ROW }, lookup)).toThrow(/No natural identifier/);
  });

  it("resolves references on the target and reports the ones it cannot find", () => {
    const key = portableFields(
      { programId: PROGRAM, practiceAreaId: AREA, matchedTerm: "ip" },
      lookup,
    );
    expect(refsIn(key)).toHaveLength(2);
    const ids: Record<string, string> = { "intellectual-property": "area-id" };
    const res = resolveFields(key, (r: PortableRef) =>
      "$area" in r ? (ids[r.$area] ?? null) : null,
    );
    expect(res.value).toEqual({ programId: null, practiceAreaId: "area-id", matchedTerm: "ip" });
    expect(res.missing).toEqual(["program example-law / clinic / Intellectual Property Clinic"]);
  });

  it("replays programs before the area links that depend on them", () => {
    const d = (table: string) => ({ table }) as PortableDecision;
    expect(
      replayOrder([
        d("program_practice_area_links"),
        d("application_deadlines"),
        d("programs"),
      ]).map((x) => x.table),
    ).toEqual(["programs", "application_deadlines", "program_practice_area_links"]);
  });
});

describe("re-reading cited evidence", () => {
  it("strips the markers the recording tools add", () => {
    expect(
      citedPassages(
        "• The application fee is $75.\n• [Year not printed; page read 2026-12-12] Applications are due March 1.",
      ),
    ).toEqual(["The application fee is $75.", "Applications are due March 1."]);
    expect(
      citedPassages(
        "Intellectual Property Clinic — on “Clinics” (https://law.example.edu/clinics)",
      ),
    ).toEqual(["Intellectual Property Clinic"]);
  });

  it("finds the passage despite spacing, punctuation and table separators", () => {
    const page = "Deadlines\nRegular decision\nMarch 1, 2027\nThe application fee is $75 .";
    expect(evidenceOnPage("Regular decision — March 1, 2027", page)).toBe(true);
    expect(evidenceOnPage("• The application fee is $75.", page)).toBe(true);
  });

  it("looks for each part of a joined date line on its own", () => {
    const page =
      "APRIL 1\n+ General Admission priority deadline.\n+ Financial Aid (FAFSA) priority deadline.";
    expect(evidenceOnPage("APRIL 1 — + Financial Aid (FAFSA) priority deadline.", page)).toBe(true);
    expect(evidenceOnPage("APRIL 15 — + Financial Aid (FAFSA) priority deadline.", page)).toBe(
      false,
    );
  });

  it("refuses when the page no longer prints the cited words", () => {
    expect(
      evidenceOnPage("Applications are due March 1, 2027.", "Applications are due April 1, 2027."),
    ).toBe(false);
    expect(evidenceOnPage(null, "anything")).toBe(false);
    expect(evidenceOnPage("", "anything")).toBe(false);
  });
});
