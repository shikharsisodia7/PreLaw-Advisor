import { describe, expect, it } from "vitest";
import { WHOLE_SCOPES } from "@/db/schema/advising";
import { csvField, toCsv } from "@/lib/advising/csv";
import { INVITE_CODE_RE, generateInviteCode, normalizeInviteCode } from "@/lib/advising/invite";
import { buildReport, cohortMetrics, reportCsv } from "@/lib/advising/report";
import {
  appointmentActions,
  appointmentTransition,
  attendanceCheck,
  canDeleteEvent,
  canEditEvent,
  eventTransition,
  registrationCheck,
  relationshipActions,
  relationshipTransition,
} from "@/lib/advising/rules";
import { SCOPE_INFO, diffGrants, isWholeScope, scopeLabel } from "@/lib/advising/scopes";
import {
  SUPPRESSED_LABEL,
  cellText,
  lsatBand,
  suppressCount,
  suppressGroup,
} from "@/lib/advising/suppression";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ADVISOR_INVITATION_STATUS,
  CREATE_FAILURE_MESSAGES,
  CREATE_OUTCOMES,
  INVALID_LINK_MESSAGE,
  INVITATION_LINK_INSTRUCTIONS,
  INVITATION_SAVED_MESSAGE,
  invitationInputSchema,
  isAdvisorInvitationStatus,
  isCreateOutcome,
} from "@/lib/advising/invitations";
import {
  generateInvitationToken,
  hashInvitationToken,
  isInvitationToken,
} from "@/lib/advising/invitation-token";
import {
  TIME_ZONE_IDS,
  appointmentZone,
  formatInZone,
  isTimeZoneId,
  timeZoneLabel,
  toLocalInput,
  zonedLocalToUtc,
} from "@/lib/advising/time";

describe("relationship transitions", () => {
  const pendingByStudent = { status: "pending" as const, requestedBy: "student" as const };
  it("only the non-requesting party accepts or declines", () => {
    expect(relationshipTransition(pendingByStudent, "advisor", "accept")).toMatchObject({
      ok: true,
      next: "active",
    });
    expect(relationshipTransition(pendingByStudent, "advisor", "decline")).toMatchObject({
      ok: true,
      next: "declined",
    });
    expect(relationshipTransition(pendingByStudent, "student", "accept").ok).toBe(false);
    expect(relationshipTransition(pendingByStudent, "student", "decline").ok).toBe(false);
    const byAdvisor = { status: "pending" as const, requestedBy: "advisor" as const };
    expect(relationshipTransition(byAdvisor, "student", "accept").ok).toBe(true);
    expect(relationshipTransition(byAdvisor, "advisor", "accept").ok).toBe(false);
  });
  it("the requester withdraws; either party ends an active relationship", () => {
    expect(relationshipTransition(pendingByStudent, "student", "withdraw")).toMatchObject({
      ok: true,
      next: "ended",
    });
    expect(relationshipTransition(pendingByStudent, "advisor", "withdraw").ok).toBe(false);
    const active = { status: "active" as const, requestedBy: "student" as const };
    expect(relationshipTransition(active, "student", "end")).toMatchObject({
      ok: true,
      next: "ended",
    });
    expect(relationshipTransition(active, "advisor", "end").ok).toBe(true);
    expect(relationshipTransition(active, "advisor", "accept").ok).toBe(false);
  });
  it("declined and ended relationships can never be reactivated", () => {
    for (const status of ["declined", "ended"] as const)
      for (const actor of ["student", "advisor"] as const)
        for (const action of ["accept", "decline", "withdraw", "end"] as const)
          expect(relationshipTransition({ status, requestedBy: "student" }, actor, action).ok).toBe(
            false,
          );
    expect(relationshipActions({ status: "ended", requestedBy: "student" }, "advisor")).toEqual([]);
  });
  it("lists the available actions per party", () => {
    expect(relationshipActions(pendingByStudent, "advisor")).toEqual(["accept", "decline"]);
    expect(relationshipActions(pendingByStudent, "student")).toEqual(["withdraw"]);
  });
});

describe("appointment transitions", () => {
  const now = new Date("2026-12-05T18:00:00Z");
  const past = new Date("2026-12-05T17:00:00Z");
  const future = new Date("2026-12-06T17:00:00Z");
  it("advisor confirms and declines; student cannot", () => {
    expect(appointmentTransition({ status: "requested" }, "advisor", "confirm", now).ok).toBe(true);
    expect(appointmentTransition({ status: "requested" }, "student", "confirm", now).ok).toBe(
      false,
    );
    expect(appointmentTransition({ status: "requested" }, "advisor", "decline", now).ok).toBe(true);
    expect(
      appointmentTransition(
        { status: "confirmed", scheduledStart: future },
        "advisor",
        "decline",
        now,
      ).ok,
    ).toBe(false);
  });
  it("either party cancels an open appointment", () => {
    expect(appointmentTransition({ status: "requested" }, "student", "cancel", now).ok).toBe(true);
    expect(
      appointmentTransition(
        { status: "confirmed", scheduledStart: future },
        "advisor",
        "cancel",
        now,
      ).ok,
    ).toBe(true);
  });
  it("completion requires a confirmed appointment that has started", () => {
    expect(
      appointmentTransition(
        { status: "confirmed", scheduledStart: future },
        "advisor",
        "complete",
        now,
      ).ok,
    ).toBe(false);
    expect(
      appointmentTransition(
        { status: "confirmed", scheduledStart: past },
        "advisor",
        "complete",
        now,
      ).ok,
    ).toBe(true);
    expect(
      appointmentTransition(
        { status: "confirmed", scheduledStart: past },
        "student",
        "complete",
        now,
      ).ok,
    ).toBe(false);
    expect(appointmentTransition({ status: "requested" }, "advisor", "complete", now).ok).toBe(
      false,
    );
  });
  it("closed appointments are final", () => {
    for (const status of ["declined", "cancelled", "completed"] as const)
      expect(appointmentActions({ status, scheduledStart: past }, "advisor", now)).toEqual([]);
  });
});

describe("event rules", () => {
  it("allows draft → published → cancelled and nothing back", () => {
    expect(eventTransition("draft", "published").ok).toBe(true);
    expect(eventTransition("draft", "cancelled").ok).toBe(true);
    expect(eventTransition("published", "cancelled").ok).toBe(true);
    expect(eventTransition("published", "draft").ok).toBe(false);
    expect(eventTransition("cancelled", "published").ok).toBe(false);
    expect(eventTransition("published", "published").ok).toBe(false);
    expect(canDeleteEvent("draft")).toBe(true);
    expect(canDeleteEvent("published")).toBe(false);
    expect(canEditEvent("cancelled")).toBe(false);
  });
  it("checks registration status, start time and capacity", () => {
    const now = new Date("2026-12-05T00:00:00Z");
    const startsAt = new Date("2026-12-10T00:00:00Z");
    expect(registrationCheck({ status: "published", startsAt, capacity: 2 }, 1, now).ok).toBe(true);
    expect(registrationCheck({ status: "published", startsAt, capacity: 2 }, 2, now).ok).toBe(
      false,
    );
    expect(registrationCheck({ status: "published", startsAt, capacity: null }, 999, now).ok).toBe(
      true,
    );
    expect(registrationCheck({ status: "draft", startsAt, capacity: null }, 0, now).ok).toBe(false);
    expect(
      registrationCheck({ status: "published", startsAt: now, capacity: null }, 0, now).ok,
    ).toBe(false);
  });
});

describe("scopes and grant diff", () => {
  it("describes every scope in plain language", () => {
    for (const s of WHOLE_SCOPES) {
      expect(SCOPE_INFO[s].label.length).toBeGreaterThan(2);
      expect(SCOPE_INFO[s].sees.length).toBeGreaterThan(0);
      expect(isWholeScope(s)).toBe(true);
    }
    expect(isWholeScope("essay")).toBe(false);
    expect(scopeLabel("lsat")).toBe("LSAT history");
  });
  it("grants only what is newly desired and revokes what is no longer desired", () => {
    const current = [
      { id: "g1", scope: "profile" as const, itemId: null },
      { id: "g2", scope: "essay" as const, itemId: "e1" },
      { id: "g3", scope: "lsat" as const, itemId: null },
    ];
    const { grant, revoke } = diffGrants(current, [
      { scope: "profile", itemId: null },
      { scope: "essay", itemId: "e2" },
      { scope: "deadlines", itemId: null },
    ]);
    expect(grant).toEqual([
      { scope: "essay", itemId: "e2" },
      { scope: "deadlines", itemId: null },
    ]);
    expect(revoke.sort()).toEqual(["g2", "g3"]);
  });
  it("nothing desired revokes everything; nothing current grants exactly the desired set", () => {
    expect(diffGrants([{ id: "a", scope: "lsat", itemId: null }], []).revoke).toEqual(["a"]);
    expect(diffGrants([], []).grant).toEqual([]);
  });
});

describe("small-cell suppression (k = 5)", () => {
  it("hides counts below 5, including zero", () => {
    expect(suppressCount(0)).toBeNull();
    expect(suppressCount(4)).toBeNull();
    expect(suppressCount(5)).toBe(5);
    expect(suppressCount(null)).toBeNull();
    expect(cellText({ count: null, hidden: true })).toBe(SUPPRESSED_LABEL);
    expect(SUPPRESSED_LABEL).toBe("Fewer than 5 — hidden to protect privacy");
  });
  it("adds a second hidden cell when only one would be hidden", () => {
    const out = suppressGroup([
      { bucket: "a", label: "A", count: 12 },
      { bucket: "b", label: "B", count: 3 },
      { bucket: "c", label: "C", count: 7 },
    ]);
    expect(out.map((c) => c.hidden)).toEqual([false, true, true]);
    expect(out[0]!.count).toBe(12);
  });
  it("hides every cell when the group total is below 5", () => {
    const out = suppressGroup(
      [
        { bucket: "a", label: "A", count: 2 },
        { bucket: "b", label: "B", count: 2 },
      ],
      { total: 4 },
    );
    expect(out.every((c) => c.hidden && c.count === null)).toBe(true);
  });
  it("bands the highest official LSAT", () => {
    expect(lsatBand(null)).toBe("none");
    expect(lsatBand(120)).toBe("120-144");
    expect(lsatBand(150)).toBe("150-154");
    expect(lsatBand(169)).toBe("165-169");
    expect(lsatBand(180)).toBe("170-180");
  });
});

describe("cohort report", () => {
  const ids = Array.from({ length: 7 }, (_, i) => `s${i}`);
  const input = {
    activeStudentIds: ids,
    grants: [
      ...ids.map((id) => ({ studentId: id, scope: "lsat", itemId: null })),
      { studentId: "s0", scope: "essay", itemId: "e1" },
      { studentId: "outsider", scope: "lsat", itemId: null },
    ],
    lsatScores: [
      ...ids.slice(0, 6).map((id) => ({
        userId: id,
        test: "lsat",
        lsatScore: 162,
        attemptKind: "official",
        attemptStatus: "completed",
        isPlanned: false,
      })),
      // A practice score never counts as official.
      {
        userId: "s6",
        test: "lsat",
        lsatScore: 175,
        attemptKind: "practice",
        attemptStatus: "completed",
        isPlanned: false,
      },
      // The advisor's own row (not a connected student) is ignored.
      {
        userId: "advisor",
        test: "lsat",
        lsatScore: 180,
        attemptKind: "official",
        attemptStatus: "completed",
        isPlanned: false,
      },
    ],
    applications: [{ userId: "s1", status: "submitted" }],
    appointments: [{ studentId: "s1", status: "requested" }],
  };
  it("counts distinct students from granted data only", () => {
    const raw = cohortMetrics(input);
    expect(raw).toContainEqual({ metric: "students", bucket: "active", students: 7 });
    expect(raw).toContainEqual({ metric: "sharing", bucket: "lsat", students: 7 });
    expect(raw).toContainEqual({ metric: "lsat_band", bucket: "160-164", students: 6 });
    expect(raw).toContainEqual({ metric: "lsat_band", bucket: "none", students: 1 });
    expect(raw.some((r) => r.bucket === "170-180")).toBe(false);
    // s1 has not granted applications, so the application row is ignored.
    expect(raw.some((r) => r.metric === "application_status")).toBe(false);
    expect(raw.some((r) => r.metric === "sharing" && r.bucket === "essay")).toBe(false);
  });
  it("suppresses small cells in the built report and the CSV", () => {
    const sections = buildReport(cohortMetrics(input));
    const band = sections.find((s) => s.metric === "lsat_band")!;
    const c160 = band.cells.find((c) => c.bucket === "160-164")!;
    expect(c160).toMatchObject({ hidden: false, count: 6 });
    expect(band.cells.filter((c) => c.bucket !== "160-164").every((c) => c.hidden)).toBe(true);
    const appts = sections.find((s) => s.metric === "appointments")!;
    expect(appts.cells.every((c) => c.hidden)).toBe(true);
    const csv = reportCsv(sections);
    expect(csv.split("\r\n")[0]).toBe("Measure,Category,Students");
    expect(csv).toContain(SUPPRESSED_LABEL);
    expect(csv).not.toMatch(/s[0-9]\b/);
  });
  it("accepts already-suppressed (null) values from the institution function", () => {
    const sections = buildReport([
      { metric: "students", bucket: "active", students: null },
      { metric: "sharing", bucket: "lsat", students: 9 },
    ]);
    // The total is hidden, so every sharing cell is hidden too.
    expect(sections.find((s) => s.metric === "sharing")!.cells.every((c) => c.hidden)).toBe(true);
  });
});

describe("invite codes", () => {
  it("generates 8–16 character A–Z/0–9 codes from a CSPRNG", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateInviteCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(INVITE_CODE_RE.test(c)).toBe(true);
    expect(generateInviteCode(8)).toHaveLength(8);
    expect(generateInviteCode(16)).toHaveLength(16);
    expect(() => generateInviteCode(7)).toThrow();
    expect(() => generateInviteCode(17)).toThrow();
  });
  it("normalizes what a student types", () => {
    expect(normalizeInviteCode(" abcd-1234 ef ")).toBe("ABCD1234EF");
    expect(normalizeInviteCode("short")).toBeNull();
    expect(normalizeInviteCode("bad*chars!!")).toBeNull();
  });
});

describe("time zones", () => {
  it("converts wall time in a zone to an instant, across DST", () => {
    expect(zonedLocalToUtc("2026-12-08T15:00", "America/Los_Angeles")!.toISOString()).toBe(
      "2026-12-08T23:00:00.000Z",
    );
    expect(zonedLocalToUtc("2026-07-08T15:00", "America/Los_Angeles")!.toISOString()).toBe(
      "2026-07-08T22:00:00.000Z",
    );
    expect(zonedLocalToUtc("2026-12-08T15:00", "America/New_York")!.toISOString()).toBe(
      "2026-12-08T20:00:00.000Z",
    );
    // 2:30 AM does not exist on the spring-forward day.
    expect(zonedLocalToUtc("2027-03-14T02:30", "America/Los_Angeles")).toBeNull();
    expect(zonedLocalToUtc("2026-02-30T10:00", "America/Los_Angeles")).toBeNull();
    expect(zonedLocalToUtc("not a date", "America/Los_Angeles")).toBeNull();
  });
  it("round-trips through the datetime-local value and formats with the zone name", () => {
    const d = zonedLocalToUtc("2026-12-08T09:30", "America/Chicago")!;
    expect(toLocalInput(d, "America/Chicago")).toBe("2026-12-08T09:30");
    expect(formatInZone(d, "America/Chicago")).toMatch(/9:30\s?AM CST/);
    expect(formatInZone(null, "America/Chicago")).toBe("Not scheduled");
  });
});

describe("csv", () => {
  it("quotes and neutralizes formulas", () => {
    expect(csvField('a,"b"')).toBe('"a,""b"""');
    expect(csvField("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvField("-5")).toBe("'-5");
    expect(csvField(null)).toBe("");
    expect(toCsv([["a", 1]])).toBe("a,1\r\n");
  });
});

describe("attendanceCheck", () => {
  const now = new Date("2030-04-01T12:00:00Z");
  it("allows a published event that has started", () => {
    expect(
      attendanceCheck({ status: "published", startsAt: new Date("2030-04-01T11:00:00Z") }, now).ok,
    ).toBe(true);
  });
  it("refuses drafts, cancelled events and events that have not started", () => {
    for (const ev of [
      { status: "draft" as const, startsAt: new Date("2030-04-01T11:00:00Z") },
      { status: "cancelled" as const, startsAt: new Date("2030-04-01T11:00:00Z") },
      { status: "published" as const, startsAt: new Date("2030-04-01T13:00:00Z") },
    ])
      expect(attendanceCheck(ev, now).ok).toBe(false);
  });
});

describe("advisor invitations (input and advisor-facing text)", () => {
  it("normalizes the email to lower case and trims the message", () => {
    const r = invitationInputSchema.parse({ email: "  Student@Example.EDU ", message: "  Hi  " });
    expect(r).toEqual({ email: "student@example.edu", message: "Hi" });
    expect(invitationInputSchema.parse({ email: "a@b.co", message: "   " }).message).toBeNull();
  });
  it("rejects bad emails and messages over 500 characters", () => {
    expect(invitationInputSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ email: `${"a".repeat(250)}@b.co` }).success).toBe(
      false,
    );
    expect(
      invitationInputSchema.safeParse({ email: "a@b.co", message: "x".repeat(501) }).success,
    ).toBe(false);
    expect(
      invitationInputSchema.safeParse({ email: "a@b.co", message: "x".repeat(500) }).success,
    ).toBe(true);
  });
  it("advisor-facing text never mentions whether an account exists", () => {
    const texts = [
      INVITATION_SAVED_MESSAGE,
      INVITATION_LINK_INSTRUCTIONS,
      ...Object.values(CREATE_FAILURE_MESSAGES),
    ];
    for (const t of texts) expect(t).not.toMatch(/no account|not registered|has an account|found/i);
    expect(CREATE_OUTCOMES).toEqual(["created", "already_invited", "limit", "self"]);
    expect(isCreateOutcome("created")).toBe(true);
    expect(isCreateOutcome("declined")).toBe(false);
  });
  it("the advisor status vocabulary has no declined state", () => {
    expect(Object.keys(ADVISOR_INVITATION_STATUS).sort()).toEqual([
      "accepted",
      "expired",
      "waiting",
      "withdrawn",
    ]);
    expect(isAdvisorInvitationStatus("declined")).toBe(false);
    expect(isAdvisorInvitationStatus("waiting")).toBe(true);
  });
});

describe("invitation link tokens", () => {
  it("generates 32 random bytes as base64url and stores only a SHA-256 hex digest", () => {
    const a = generateInvitationToken();
    const b = generateInvitationToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a.token, "base64url")).toHaveLength(32);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).toBe(hashInvitationToken(a.token));
    expect(a.hash).not.toContain(a.token);
    // Same digest as Postgres' encode(sha256(convert_to('abc', 'UTF8')), 'hex').
    expect(hashInvitationToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("accepts only well-formed tokens", () => {
    expect(isInvitationToken("A".repeat(43))).toBe(true);
    expect(isInvitationToken("A".repeat(42))).toBe(false);
    expect(isInvitationToken(`${"A".repeat(42)}/`)).toBe(false);
    expect(isInvitationToken(null)).toBe(false);
  });
  it("uses one generic message and states the link rules", () => {
    expect(INVALID_LINK_MESSAGE).toBe("This invitation link is not valid for your account.");
    expect(INVITATION_LINK_INSTRUCTIONS).toMatch(/works once/);
    expect(INVITATION_LINK_INSTRUCTIONS).toMatch(/expires in 30 days/);
  });
});

describe("appointment time zones", () => {
  it("uses the stored zone and labels it", () => {
    expect(appointmentZone("America/New_York", "America/Los_Angeles")).toEqual({
      zone: "America/New_York",
      label: "Eastern (New York)",
      fallback: false,
    });
  });
  it("falls back to the default zone for old rows and unknown values", () => {
    expect(appointmentZone(null, "America/Los_Angeles")).toEqual({
      zone: "America/Los_Angeles",
      label: "Pacific (Los Angeles)",
      fallback: true,
    });
    expect(appointmentZone("Europe/Paris", "America/Chicago")).toMatchObject({
      zone: "America/Chicago",
      fallback: true,
    });
    expect(timeZoneLabel("Europe/Not_Listed")).toBe("Europe/Not Listed");
    expect(isTimeZoneId("America/Phoenix")).toBe(true);
    expect(isTimeZoneId("UTC")).toBe(false);
  });
  it("renders the same instant differently per stored zone", () => {
    const at = new Date("2026-12-08T23:00:00Z");
    const ny = appointmentZone("America/New_York", "America/Los_Angeles");
    const old = appointmentZone(null, "America/Los_Angeles");
    expect(formatInZone(at, ny.zone)).toMatch(/6:00\s?PM EST/);
    expect(formatInZone(at, old.zone)).toMatch(/3:00\s?PM PST/);
  });
  it("the 0025 CHECK constraint allows exactly TIME_ZONE_IDS", () => {
    const sqlText = readFileSync(
      path.resolve(import.meta.dirname, "../../drizzle/0025_appointment_time_zone.sql"),
      "utf8",
    );
    const check = /time_zone IN \(([^)]*)\)/.exec(sqlText)?.[1] ?? "";
    const ids = [...check.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual([...TIME_ZONE_IDS].sort());
  });
});
