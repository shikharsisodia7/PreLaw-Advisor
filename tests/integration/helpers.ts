import { randomUUID } from "node:crypto";
import { admissionsCycles, authUser, lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";

/** Test fixtures — these rows exist only in the isolated test database. */
export async function createUser(label: string) {
  const id = `test-${label}-${randomUUID()}`;
  await getDb()
    .insert(authUser)
    .values({ id, name: `Test ${label}`, email: `${id}@example.test`, emailVerified: true });
  return { id, email: `${id}@example.test`, name: `Test ${label}`, emailVerified: true };
}

export async function createSchool(slug = `fixture-school-${randomUUID().slice(0, 8)}`) {
  const [s] = await getDb()
    .insert(lawSchools)
    .values({
      slug,
      name: `Fixture School ${slug}`,
      accreditationStatus: "aba_approved",
      state: "CA",
      city: "Test City",
      abaSchoolCode: Math.floor(Math.random() * 1e8),
    })
    .returning();
  return s!;
}

export async function ensureTestCycle(label = "2026-2027") {
  const entry = Number(label.slice(5));
  const [c] = await getDb()
    .insert(admissionsCycles)
    .values({ label, entryYear: entry, startsOn: `${entry - 1}-08-01`, endsOn: `${entry}-07-31` })
    .onConflictDoNothing()
    .returning();
  return c;
}
