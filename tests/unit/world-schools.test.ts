import { describe, expect, it } from "vitest";
import {
  cleanWebsite,
  inceptionYear,
  parseWorldSchools,
  qidFromUri,
  siteHost,
} from "@/lib/world/wikidata";
import { countrySlug } from "@/server/world";

const b = (o: Record<string, string>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

describe("parseWorldSchools", () => {
  it("merges the rows of one school and keeps the first value seen", () => {
    const { rows, skipped } = parseWorldSchools({
      results: {
        bindings: [
          b({
            s: "http://www.wikidata.org/entity/Q1",
            sLabel: "Example Law School",
            countryLabel: "Kenya",
            cc: "KE",
          }),
          b({
            s: "http://www.wikidata.org/entity/Q1",
            sLabel: "Example Law School",
            countryLabel: "Kenya",
            cityLabel: "Nairobi",
            web: "https://law.example.ke/",
            inc: "1985-01-01T00:00:00Z",
          }),
        ],
      },
    });
    expect(skipped).toBe(0);
    expect(rows).toEqual([
      expect.objectContaining({
        wikidataId: "Q1",
        name: "Example Law School",
        countryCode: "KE",
        city: "Nairobi",
        websiteUrl: "https://law.example.ke/",
        inceptionYear: 1985,
      }),
    ]);
  });

  it("never invents a name or a country", () => {
    const { rows, skipped } = parseWorldSchools({
      results: {
        bindings: [
          // The label service returns the bare identifier when there is no label.
          b({ s: "http://www.wikidata.org/entity/Q2", sLabel: "Q2" }),
          b({ s: "http://www.wikidata.org/entity/Q3", sLabel: "Faculty of Law, Somewhere" }),
          b({ s: "http://www.wikidata.org/entity/Q4", sLabel: "Department of Criminology" }),
          b({ s: "http://www.wikidata.org/entity/Q5", sLabel: "Center for Air and Space Law" }),
        ],
      },
    });
    expect(skipped).toBe(3);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ countryName: "Country not stated", city: null });
  });

  it("keeps only web links and plausible years", () => {
    expect(cleanWebsite("javascript:alert(1)")).toBeNull();
    expect(cleanWebsite("ftp://x.example/")).toBeNull();
    expect(cleanWebsite("https://law.example.org/a#top")).toBe("https://law.example.org/a");
    expect(inceptionYear("1848-01-01T00:00:00Z")).toBe(1848);
    expect(inceptionYear("0300-01-01T00:00:00Z")).toBeNull();
    expect(inceptionYear("2999-01-01T00:00:00Z")).toBeNull();
    expect(inceptionYear(undefined)).toBeNull();
  });

  it("reads identifiers and hosts", () => {
    expect(qidFromUri("http://www.wikidata.org/entity/Q42")).toBe("Q42");
    expect(qidFromUri("http://www.wikidata.org/prop/P31")).toBeNull();
    expect(siteHost("https://www.Law.Example.edu/x")).toBe("law.example.edu");
    expect(siteHost("not a url")).toBeNull();
  });

  it("makes stable country slugs", () => {
    expect(countrySlug("United Kingdom")).toBe("united-kingdom");
    expect(countrySlug("Côte d'Ivoire")).toBe("cote-d-ivoire");
    expect(countrySlug("People's Republic of China")).toBe("people-s-republic-of-china");
  });
});

import { matchAbaByName } from "@/lib/world/match";

describe("matchAbaByName", () => {
  const aba = [
    { id: "a", names: ["St. John's University School of Law"] },
    { id: "b", names: ["Texas Tech University School of Law"] },
    { id: "c", names: ["University of Nebraska College of Law"] },
    { id: "d", names: ["Widener University Delaware Law School"] },
    { id: "e", names: ["University of Washington School of Law"] },
    { id: "f", names: ["Washington University School of Law"] },
  ];
  it("treats Saint/St. and Technical/Tech as the same word", () => {
    expect(matchAbaByName("Saint John's University School of Law", aba)).toBe("a");
    expect(matchAbaByName("Texas Technical University School of Law", aba)).toBe("b");
  });
  it("uses checked aliases only when the ABA record exists", () => {
    expect(matchAbaByName("University of Nebraska–Lincoln College of Law", aba)).toBe("c");
    expect(matchAbaByName("Widener University School of Law - Delaware Campus", aba)).toBe("d");
    expect(matchAbaByName("Nova Southeastern University Shepard Broad Law Center", aba)).toBeNull();
  });
  it("refuses an ambiguous name", () => {
    expect(matchAbaByName("Washington School of Law", aba)).toBeNull();
  });
});
