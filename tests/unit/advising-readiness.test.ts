import { describe, expect, it } from "vitest";
import {
  applicationReadiness,
  deadlineAwareness,
  highestOfficialLsat,
  type ReadinessApp,
} from "@/lib/advising/readiness";
import { matchesRosterQuery, normalizeRosterQuery } from "@/lib/advising/roster";

const app = (over: Partial<ReadinessApp>): ReadinessApp => ({
  id: "a",
  school: "School",
  cycle: "2026-2027",
  status: "in_progress",
  submittedOn: null,
  checklistDone: 0,
  checklistTotal: 0,
  decision: null,
  ...over,
});

describe("application readiness", () => {
  it("groups by stage, counts open checklist items, and never ranks schools", () => {
    const out = applicationReadiness([
      app({
        id: "1",
        school: "Zeta",
        status: "admitted",
        decision: { outcome: "admitted", decisionDate: "2027-03-01" },
      }),
      app({ id: "2", school: "Beta", status: "submitted", submittedOn: "2026-11-01" }),
      app({
        id: "3",
        school: "Alpha",
        status: "ready_to_submit",
        checklistDone: 3,
        checklistTotal: 5,
      }),
      app({ id: "4", school: "Gamma", status: "planning" }),
    ]);
    expect(out.map((a) => [a.school, a.stage, a.openItems])).toEqual([
      ["Alpha", "in_progress", 2],
      ["Gamma", "in_progress", 0],
      ["Beta", "submitted", 0],
      ["Zeta", "decided", 0],
    ]);
  });
});

describe("deadline awareness", () => {
  const dl = (id: string, dueDate: string, done = false) => ({
    id,
    title: id,
    dueDate,
    completedAt: done ? new Date() : null,
  });

  it("splits open deadlines by calendar date only, without shifting through UTC", () => {
    const out = deadlineAwareness(
      [
        dl("past", "2026-12-11"),
        dl("today", "2026-12-12"),
        dl("in60", "2027-02-10"),
        dl("in61", "2027-02-11"),
        dl("done", "2026-12-13", true),
      ],
      "2026-12-12",
    );
    expect(out.overdue.map((d) => [d.id, d.days])).toEqual([["past", -1]]);
    expect(out.upcoming.map((d) => [d.id, d.days])).toEqual([
      ["today", 0],
      ["in60", 60],
    ]);
    expect(out.doneCount).toBe(1);
  });
});

describe("highest official LSAT", () => {
  const s = (over: Record<string, unknown>) => ({
    test: "lsat",
    attemptKind: "official",
    attemptStatus: "completed",
    isPlanned: false,
    lsatScore: 160,
    testDate: "2026-09-12",
    ...over,
  });

  it("uses completed official attempts only, never practice, planned or cancelled ones", () => {
    expect(
      highestOfficialLsat([
        s({ lsatScore: 158 }),
        s({ lsatScore: 175, attemptKind: "practice" }),
        s({ lsatScore: 172, attemptStatus: "cancelled" }),
        s({ lsatScore: 170, isPlanned: true }),
        s({ lsatScore: 165 }),
        s({ test: "gre", lsatScore: null }),
      ]),
    ).toBe(165);
  });

  it("is null, not zero, when nothing qualifies", () => {
    expect(highestOfficialLsat([s({ attemptKind: "diagnostic" })])).toBeNull();
    expect(highestOfficialLsat([])).toBeNull();
  });
});

describe("roster search", () => {
  const ana = { name: "Ana Núñez", email: "ana@example.edu", scopes: ["LSAT history"] };
  it("matches every word against name, email and shared categories, ignoring case and accents", () => {
    expect(matchesRosterQuery("", ana)).toBe(true);
    expect(matchesRosterQuery("nunez", ana)).toBe(true);
    expect(matchesRosterQuery("ANA example.edu", ana)).toBe(true);
    expect(matchesRosterQuery("lsat", ana)).toBe(true);
    expect(matchesRosterQuery("ana deadlines", ana)).toBe(false);
  });
  it("trims and caps the query", () => {
    expect(normalizeRosterQuery("  x  ")).toBe("x");
    expect(normalizeRosterQuery("y".repeat(300))).toHaveLength(100);
    expect(normalizeRosterQuery(undefined)).toBe("");
  });
});
