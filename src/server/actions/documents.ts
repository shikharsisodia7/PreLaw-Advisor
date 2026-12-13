"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applications, userDocuments } from "@/db/schema";
import { DOCUMENT_KINDS } from "@/lib/documents";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

const schema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, "Enter a title").max(200),
  kind: z.enum(DOCUMENT_KINDS),
  applicationId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
});

/**
 * Rename a document, change its type, or link it to a different application (or none). The
 * file itself never changes. The application must be visible under RLS.
 */
export async function updateDocument(input: z.input<typeof schema>): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = schema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid document.", "invalid");
  const { id, title, kind } = p.data;
  const applicationId = p.data.applicationId ?? null;
  const res = await withUserScope(u.id, async (tx) => {
    if (applicationId) {
      const app = await tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.id, applicationId))
        .limit(1);
      if (!app[0]) return "no_app" as const;
    }
    const r = await tx
      .update(userDocuments)
      .set({ title, kind, applicationId })
      .where(eq(userDocuments.id, id))
      .returning({ id: userDocuments.id });
    return r[0] ? ("ok" as const) : ("missing" as const);
  });
  if (res === "no_app") return fail("Application not found.", "not_found");
  if (res === "missing") return fail("Document not found.", "not_found");
  revalidatePath("/documents");
  if (applicationId) revalidatePath(`/applications/${applicationId}`);
  return ok();
}
