import { NextResponse, type NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { applications, userDocuments } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import {
  deleteObject,
  FileValidationError,
  MAX_DOCUMENT_BYTES,
  newStorageKey,
  putObject,
  safeFileName,
  validateUpload,
} from "@/lib/storage";

export const runtime = "nodejs";

const KINDS = [
  "resume",
  "personal_statement",
  "supplemental_essay",
  "addendum",
  "transcript_unofficial",
  "scholarship_letter",
  "decision_letter",
  "other",
] as const;
const MAX_DOCUMENTS_PER_USER = 100;
const MAX_TOTAL_BYTES_PER_USER = 100 * 1024 * 1024;

const meta = z.object({
  kind: z.enum(KINDS),
  title: z.string().trim().min(1).max(200),
  applicationId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

/** Upload a private document (multipart/form-data: file, kind, title, applicationId?). */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload documents." }, { status: 401 });
  const limit = await consumeRateLimit(`upload:${user.id}`, { window: 3600, max: 60 });
  if (!limit.allowed)
    return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_DOCUMENT_BYTES + 64 * 1024) {
    return NextResponse.json(
      { error: `Files must be ${Math.floor(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB or smaller.` },
      { status: 413 },
    );
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Upload could not be read." }, { status: 400 });
  }
  const file = form.get("file");
  const parsed = meta.safeParse({
    kind: form.get("kind"),
    title: form.get("title"),
    applicationId: form.get("applicationId") ?? undefined,
  });
  if (!(file instanceof File) || !parsed.success)
    return NextResponse.json({ error: "Choose a file, a type and a title." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  let v;
  try {
    v = validateUpload(file.name, file.type, bytes);
  } catch (err) {
    if (err instanceof FileValidationError)
      return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
  const key = newStorageKey(user.id, v.ext);
  const created = await withUserScope(user.id, async (tx) => {
    // A free account may hold a limited number and total size of documents.
    const [held] = await tx
      .select({
        n: sql<number>`count(*)::int`,
        bytes: sql<number>`coalesce(sum(${userDocuments.byteSize}), 0)::bigint`,
      })
      .from(userDocuments);
    if (
      (held?.n ?? 0) >= MAX_DOCUMENTS_PER_USER ||
      Number(held?.bytes ?? 0) + v.size > MAX_TOTAL_BYTES_PER_USER
    )
      return "quota" as const;
    if (parsed.data.applicationId) {
      const app = await tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.id, parsed.data.applicationId))
        .limit(1);
      if (!app[0]) return null;
    }
    const [row] = await tx
      .insert(userDocuments)
      .values({
        userId: user.id,
        kind: parsed.data.kind,
        title: parsed.data.title,
        originalFileName: safeFileName(file.name),
        mimeType: v.mime,
        byteSize: v.size,
        sha256: v.sha256,
        storageKey: key,
        applicationId: parsed.data.applicationId ?? null,
      })
      .returning({ id: userDocuments.id });
    return row!;
  });
  if (created === "quota")
    return NextResponse.json(
      {
        error: `Storage is full: an account can hold ${MAX_DOCUMENTS_PER_USER} documents or ${Math.round(MAX_TOTAL_BYTES_PER_USER / 1024 / 1024)} MB. Delete a document to make room.`,
      },
      { status: 413 },
    );
  if (!created) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  try {
    await putObject(user.id, created.id, key, bytes, v.mime);
  } catch (err) {
    console.error("Document storage failed", {
      documentId: created.id,
      error: err instanceof Error ? err.message : "unknown",
    });
    await withUserScope(user.id, (tx) =>
      tx.delete(userDocuments).where(eq(userDocuments.id, created.id)),
    );
    return NextResponse.json(
      { error: "The file could not be stored. Please try again." },
      { status: 502 },
    );
  }
  return NextResponse.json({ id: created.id }, { status: 201 });
}

/** Delete a document the caller owns (?id=). */
export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const doc = await withUserScope(
    user.id,
    async (tx) =>
      (await tx.select().from(userDocuments).where(eq(userDocuments.id, id)).limit(1))[0],
  );
  if (!doc) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await deleteObject(user.id, doc.id, doc.storageKey);
  await withUserScope(user.id, (tx) => tx.delete(userDocuments).where(eq(userDocuments.id, id)));
  return NextResponse.json({ ok: true });
}
