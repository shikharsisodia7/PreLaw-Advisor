import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  applicantActivities,
  applicationChecklistItems,
  applications,
  essaySchoolLinks,
  userDocumentBlobs,
  userDocuments,
  userEssays,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage } from "@/ingest/store";

import { createSchool, createUser, ensureTestCycle } from "./helpers";
/** Assert a DB operation is rejected with a message matching `re` (checks the driver cause). */
async function rejectsWith(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the operation to be rejected").not.toBeNull();
  expect(dbErrorMessage(err)).toMatch(re);
}

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;
let appId: string;
let essayId: string;
let docId: string;

beforeAll(async () => {
  A = await createUser("a");
  B = await createUser("b");
  const school = await createSchool();
  const cycle = await ensureTestCycle();
  const cycleId =
    cycle?.id ??
    (
      await getDb().execute<{ id: string }>(
        sql`select id from admissions_cycles where label = '2026-2027'`,
      )
    ).rows[0]!.id;
  await withUserScope(A.id, async (tx) => {
    const [app] = await tx
      .insert(applications)
      .values({ userId: A.id, lawSchoolId: school.id, cycleId })
      .returning();
    appId = app!.id;
    await tx
      .insert(applicationChecklistItems)
      .values({ userId: A.id, applicationId: appId, source: "custom", title: "A's item" });
    const [e] = await tx
      .insert(userEssays)
      .values({ userId: A.id, title: "A essay", kind: "personal_statement" })
      .returning();
    essayId = e!.id;
    const [d] = await tx
      .insert(userDocuments)
      .values({
        userId: A.id,
        kind: "resume",
        title: "A resume",
        originalFileName: "r.pdf",
        mimeType: "application/pdf",
        byteSize: 5,
        sha256: "x",
        storageKey: `k-${appId}`,
      })
      .returning();
    docId = d!.id;
    await tx
      .insert(userDocumentBlobs)
      .values({ documentId: docId, userId: A.id, content: Buffer.from("%PDF-") });
  });
});

afterAll(async () => {
  await getPool().end();
});

describe("row-level security", () => {
  it("keeps activities private to their owner", async () => {
    const [mine] = await withUserScope(A.id, (tx) =>
      tx
        .insert(applicantActivities)
        .values({ userId: A.id, category: "legal_internship", title: "Legal intern" })
        .returning(),
    );
    await withUserScope(B.id, async (tx) => {
      expect(await tx.select().from(applicantActivities)).toHaveLength(0);
      const upd = await tx
        .update(applicantActivities)
        .set({ title: "hijacked" })
        .where(eq(applicantActivities.id, mine!.id))
        .returning();
      expect(upd).toHaveLength(0);
    });
    await rejectsWith(
      withUserScope(B.id, (tx) =>
        tx
          .insert(applicantActivities)
          .values({ userId: A.id, category: "research", title: "spoof" }),
      ),
      /row-level security/,
    );
    await rejectsWith(
      withUserScope(A.id, (tx) =>
        tx
          .insert(applicantActivities)
          .values({ userId: A.id, category: "not_a_category" as "other", title: "bad" }),
      ),
      /applicant_activities_category/,
    );
  });

  it("lets the owner read their rows", async () => {
    const rows = await withUserScope(A.id, (tx) => tx.select().from(applications));
    expect(rows.map((r) => r.id)).toContain(appId);
  });

  it("hides another user's rows entirely", async () => {
    await withUserScope(B.id, async (tx) => {
      expect(await tx.select().from(applications)).toHaveLength(0);
      expect(await tx.select().from(applicationChecklistItems)).toHaveLength(0);
      expect(await tx.select().from(userEssays)).toHaveLength(0);
      expect(await tx.select().from(userDocuments)).toHaveLength(0);
      expect(await tx.select().from(userDocumentBlobs)).toHaveLength(0);
      expect(await tx.select().from(applications).where(eq(applications.id, appId))).toHaveLength(
        0,
      );
    });
  });

  it("silently affects nothing when another user updates or deletes by id", async () => {
    await withUserScope(B.id, async (tx) => {
      const upd = await tx
        .update(applications)
        .set({ notes: "hijacked" })
        .where(eq(applications.id, appId))
        .returning();
      expect(upd).toHaveLength(0);
      const del = await tx.delete(userEssays).where(eq(userEssays.id, essayId)).returning();
      expect(del).toHaveLength(0);
    });
    const still = await withUserScope(A.id, (tx) =>
      tx.select().from(userEssays).where(eq(userEssays.id, essayId)),
    );
    expect(still).toHaveLength(1);
  });

  it("rejects rows that claim another user's id", async () => {
    await rejectsWith(
      withUserScope(B.id, (tx) =>
        tx.insert(userEssays).values({ userId: A.id, title: "spoof", kind: "other" }),
      ),
      /row-level security/,
    );
  });

  it("rejects attaching rows to another user's application or essay (IDOR via foreign keys)", async () => {
    await rejectsWith(
      withUserScope(B.id, (tx) =>
        tx
          .insert(applicationChecklistItems)
          .values({ userId: B.id, applicationId: appId, source: "custom", title: "attach" }),
      ),
      /row-level security/,
    );
    const [mine] = await withUserScope(B.id, (tx) =>
      tx.insert(userEssays).values({ userId: B.id, title: "B essay", kind: "other" }).returning(),
    );
    await rejectsWith(
      withUserScope(B.id, (tx) =>
        tx
          .insert(essaySchoolLinks)
          .values({ userId: B.id, essayId: mine!.id, applicationId: appId }),
      ),
      /row-level security/,
    );
  });

  it("cannot move a row to another owner", async () => {
    await rejectsWith(
      withUserScope(A.id, (tx) =>
        tx.update(applications).set({ userId: B.id }).where(eq(applications.id, appId)),
      ),
      /row-level security/,
    );
  });

  it("gives user-scoped sessions read-only access to public data and no access to auth tables", async () => {
    await withUserScope(B.id, async (tx) => {
      const r = await tx.execute(sql`select count(*)::int as n from law_schools`);
      expect(Number((r.rows[0] as { n: number }).n)).toBeGreaterThan(0);
    });
    await rejectsWith(
      withUserScope(B.id, (tx) => tx.execute(sql`update law_schools set name = 'x'`)),
      /permission denied/,
    );
    await rejectsWith(
      withUserScope(B.id, (tx) => tx.execute(sql`select * from auth_account`)),
      /permission denied/,
    );
    await rejectsWith(
      withUserScope(B.id, (tx) => tx.execute(sql`select * from user_roles`)),
      /permission denied/,
    );
  });
});
