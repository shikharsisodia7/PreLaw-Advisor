import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  humanize,
  PREPARING_STATUSES,
  SAVED_STATUSES,
  savedStatusForApplication,
} from "@/lib/status";
import { applicationStatus } from "@/db/schema/enums";

describe("application lifecycle statuses", () => {
  it("matches the database enum exactly, in order", () => {
    expect([...APPLICATION_STATUSES]).toEqual(applicationStatus.enumValues);
  });

  it("maps every application status to a valid saved-school status", () => {
    for (const s of APPLICATION_STATUSES)
      expect(SAVED_STATUSES as readonly string[]).toContain(savedStatusForApplication(s));
    expect(savedStatusForApplication("ready_to_submit")).toBe("applying");
    expect(savedStatusForApplication("interview_completed")).toBe("interview");
    expect(savedStatusForApplication("deferred")).toBe("submitted");
  });

  it("labels the new statuses in plain language", () => {
    expect(humanize("ready_to_submit")).toBe("Ready to submit");
    expect(humanize("interview")).toBe("Interview requested");
    expect(humanize("interview_completed")).toBe("Interview completed");
    expect(humanize("deferred")).toBe("Deferred");
  });

  it("treats only pre-submission statuses as still preparing", () => {
    expect([...PREPARING_STATUSES]).toEqual(["planning", "in_progress", "ready_to_submit"]);
  });
});
