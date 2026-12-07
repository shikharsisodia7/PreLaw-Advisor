import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, getPool } from "@/lib/db/client";
import { todayIn } from "@/lib/deadlines";
import { addDaysIso } from "@/lib/advisor/records";
import { createUser } from "./helpers";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", () => ({ getSessionUser: async () => session.current }));
// Never call a model from tests: force the no-AI path.
vi.mock("@/server/advisor-config", () => ({ advisorConfigured: () => false }));

const { askAdvisor } = await import("@/server/actions/advisor");

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;
const today = todayIn();

async function listing(published: boolean) {
  const id = randomUUID();
  const slug = `ctx-${id.slice(0, 8)}`;
  const verifiedAt = new Date().toISOString();
  await getDb().execute(sql`
    insert into legal_opportunities (id, slug, organization, title, description, category,
      employer_type, source_url, source_authority, retrieved_at, dedupe_key,
      verification_status, publication_status, last_verified_at, published_at, deadline_kind)
    values (${id}, ${slug}, 'Fixture Court', ${published ? "Visible Internship" : "Hidden Draft"},
      'test', 'court_internship', 'court', 'https://court.example.gov/x', 1, now(), ${slug},
      ${published ? "verified" : "pending_review"}, ${published ? "published" : "draft"},
      ${published ? verifiedAt : null}, ${published ? verifiedAt : null}, 'rolling')`);
  return id;
}

beforeAll(async () => {
  A = await createUser("ctx-a");
  B = await createUser("ctx-b");
  const db = getDb();
  await db.execute(sql`
    insert into applicant_test_scores (user_id, test, lsat_score, test_date, attempt_kind, attempt_status)
    values (${A.id}, 'lsat', 161, '2026-09-01', 'official', 'completed'),
           (${A.id}, 'lsat', 175, '2026-10-01', 'practice', 'completed'),
           (${B.id}, 'lsat', 170, '2026-09-01', 'official', 'completed')`);
  await db.execute(sql`
    insert into user_deadlines (user_id, title, due_date, kind)
    values (${A.id}, 'Mine soon', ${addDaysIso(today, 3)}, 'other'),
           (${A.id}, 'Mine later', ${addDaysIso(today, 90)}, 'other'),
           (${B.id}, 'Not mine', ${addDaysIso(today, 3)}, 'other')`);
  const pub = await listing(true);
  const draft = await listing(false);
  // Owner connection simulates a save made before the listing was unpublished.
  await db.execute(sql`
    insert into saved_opportunities (user_id, opportunity_id, status)
    values (${A.id}, ${pub}, 'interested'), (${A.id}, ${draft}, 'applying')`);
});
afterAll(async () => {
  await getPool().end();
});
beforeEach(() => {
  session.current = null;
});

const as = (u: typeof A) =>
  (session.current = { id: u.id, email: u.email, name: "T", emailVerified: true });

describe("AI advisor context", () => {
  it("requires a session", async () => {
    const r = await askAdvisor({ question: "What is due?" });
    expect(r.ok).toBe(false);
  });

  it("includes none of the student's records unless asked", async () => {
    as(A);
    const r = await askAdvisor({ question: "What is due soon?" });
    expect(r.ok && r.data.records).toEqual([]);
  });

  it("separates official and practice LSAT history and labels it as the student's data", async () => {
    as(A);
    const r = await askAdvisor({ question: "How is my LSAT going?", includeLsat: true });
    if (!r.ok) throw new Error(r.error);
    expect(r.data.generated).toBe(false);
    const rec = r.data.records.find((x) => x.label === "Your LSAT history")!;
    expect(rec.kind).toBe("your_data");
    expect(rec.text).toContain("highest 161");
    expect(rec.text).toContain("most recent 175");
    expect(rec.text).not.toContain("highest 175");
    expect(rec.text).not.toContain("170");
  });

  it("returns only this student's deadlines inside the 30-day window", async () => {
    as(A);
    const r = await askAdvisor({ question: "What is due?", includeDeadlines: true });
    if (!r.ok) throw new Error(r.error);
    const text = r.data.records[0]!.text;
    expect(text).toContain("Mine soon");
    expect(text).not.toContain("Mine later");
    expect(text).not.toContain("Not mine");
  });

  it("shows saved opportunities only while the listing is published", async () => {
    as(A);
    const r = await askAdvisor({ question: "Which roles did I save?", includeOpportunities: true });
    if (!r.ok) throw new Error(r.error);
    const text = r.data.records[0]!.text;
    expect(text).toContain("Visible Internship");
    expect(text).not.toContain("Hidden Draft");
    expect(text).toContain("listing last verified");
  });

  it("never shows another student's opportunities", async () => {
    as(B);
    const r = await askAdvisor({ question: "Which roles did I save?", includeOpportunities: true });
    if (!r.ok) throw new Error(r.error);
    expect(r.data.records[0]!.text).toBe("no saved opportunities");
  });
});
