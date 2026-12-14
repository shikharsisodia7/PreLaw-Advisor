import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  demographicShareJoin,
  filtersFromParams,
  filtersToParams,
  fromFor,
  whereClauses,
} from "@/server/directory";
import { reportYearsText, studentBodyYearsText } from "@/components/schools/directory-filters";
import { SHARE_GROUPS } from "@/lib/demographic-groups";

const dialect = new PgDialect();
const render = (q: ReturnType<typeof sql>) => dialect.sqlToQuery(q);

describe("share-of-J.D.-students filter params", () => {
  it("parses a chosen group with its range and round-trips it", () => {
    const { filters } = filtersFromParams({ demoGroup: "women", demoPctMin: "50" });
    expect(filters).toMatchObject({ demoGroup: "women", demoPctMin: 50 });
    const back = new URLSearchParams(filtersToParams(filters));
    expect(back.get("demoGroup")).toBe("women");
    expect(back.get("demoPctMin")).toBe("50");
    expect(back.get("demoPctMax")).toBeNull();
  });

  it("reads a range with no group as people of color", () => {
    expect(filtersFromParams({ demoPctMax: "30" }).filters.demoGroup).toBe("people_of_color");
  });

  it("drops a group with no range, and an unknown group falls back to people of color", () => {
    expect(filtersFromParams({ demoGroup: "black" }).filters.demoGroup).toBeUndefined();
    expect(filtersFromParams({ demoGroup: "total", demoPctMin: "10" }).filters.demoGroup).toBe(
      "people_of_color",
    );
    expect(filtersFromParams({ demoGroup: "unknown", demoPctMin: "10" }).filters.demoGroup).toBe(
      "people_of_color",
    );
  });

  it("keeps the older people-of-color links working", () => {
    const { filters } = filtersFromParams({ pocPctMin: "25", pocPctMax: "60" });
    expect(filters).toMatchObject({
      demoGroup: "people_of_color",
      demoPctMin: 25,
      demoPctMax: 60,
    });
    // New params win over the old ones.
    expect(filtersFromParams({ pocPctMin: "25", demoPctMin: "40" }).filters.demoPctMin).toBe(40);
    // Out-of-range old values are dropped like new ones.
    expect(filtersFromParams({ pocPctMin: "120" }).filters.demoGroup).toBeUndefined();
  });

  it("offers every ABA group except unknown and the all-students total", () => {
    expect(SHARE_GROUPS).not.toContain("unknown");
    expect(SHARE_GROUPS).not.toContain("total");
    expect(SHARE_GROUPS).toContain("women");
  });
});

describe("share-of-J.D.-students query", () => {
  it("joins the share only when the filter is set", () => {
    expect(render(fromFor({})).sql).not.toContain("share_pct");
    expect(render(fromFor({ facultyMin: 10 })).sql).not.toContain("share_pct");
    expect(render(fromFor({ demoGroup: "asian", demoPctMin: 10 })).sql).toContain("share_pct");
  });

  it("binds the group as a parameter and pins the latest all-students report", () => {
    const q = render(demographicShareJoin("black"));
    expect(q.params).toContain("black");
    expect(q.sql).not.toContain("'black'");
    expect(q.sql).toMatch(/al\."group" = 'total'/);
    expect(q.sql).toMatch(/g\.report_year = al\.report_year/);
    expect(q.sql).toMatch(/ORDER BY al\.report_year DESC LIMIT 1/);
    expect(q.sql).toMatch(/verification_status = 'verified'/);
  });

  it("reads women from the gender column of the all-students row", () => {
    const q = render(demographicShareJoin("women"));
    expect(q.sql).toContain("al.women");
    expect(q.sql).not.toContain("JOIN enrollment_demographics g");
  });

  it("filters on the share with both bounds, never coalescing a missing value", () => {
    const where = render(
      sql.join(whereClauses({ demoGroup: "women", demoPctMin: 40, demoPctMax: 60 }), sql` AND `),
    );
    expect(where.sql).toContain("demo.share_pct >=");
    expect(where.sql).toContain("demo.share_pct <=");
    expect(where.params).toEqual(expect.arrayContaining([40, 60]));
    expect(where.sql).not.toMatch(/coalesce\(demo/);
  });

  it("filters faculty and transfers on their latest reports", () => {
    const where = render(
      sql.join(whereClauses({ facultyMin: 30, transfersInMax: 0 }), sql` AND `),
    ).sql;
    expect(where).toContain("fac.full_time_faculty >=");
    expect(where).toContain("tr.transfers_in <=");
    const from = render(fromFor({})).sql;
    expect(from).toMatch(/faculty_statistics f[\s\S]*ORDER BY f\.report_year DESC LIMIT 1/);
    expect(from).toMatch(/transfer_statistics t[\s\S]*ORDER BY t\.report_year DESC LIMIT 1/);
  });
});

describe("report years shown beside the student-body filters", () => {
  it("names one year, a span, or says nothing is loaded", () => {
    expect(reportYearsText({ schools: 196, yearMin: 2025, yearMax: 2025 })).toBe("2025");
    expect(reportYearsText({ schools: 196, yearMin: 2023, yearMax: 2025 })).toBe("2023–2025");
    expect(reportYearsText({ schools: 0, yearMin: null, yearMax: null })).toBeNull();
  });

  it("says which report each filter reads", () => {
    const text = studentBodyYearsText({
      faculty: { schools: 196, yearMin: 2025, yearMax: 2025 },
      transfers: { schools: 1, yearMin: 2024, yearMax: 2024 },
      demographics: { schools: 0, yearMin: null, yearMax: null },
    });
    expect(text).toContain("full-time faculty, 2025 (196 schools)");
    expect(text).toContain("transfers in, 2024 (1 school)");
    expect(text).toContain("enrollment by group, not yet loaded");
    expect(text).toContain("never read as zero");
  });
});
