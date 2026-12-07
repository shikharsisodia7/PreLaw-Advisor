import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { userDocuments } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import {
  createDownloadUrl,
  documentReadableBy,
  readObject,
  safeFileName,
  storageDriver,
  verifyDownloadToken,
} from "@/lib/storage";

export const runtime = "nodejs";

/**
 * GET /api/documents/:id/download
 *  - without a signature: checks access and redirects to a fresh short-lived signed URL
 *  - with ?exp&sig (database/local drivers): verifies the HMAC, that it was issued to THIS
 *    signed-in user, and ownership or an active advisor grant for this document (RLS), then
 *    streams the file as an attachment. A revoked grant fails both steps.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const exp = req.nextUrl.searchParams.get("exp");
  const sig = req.nextUrl.searchParams.get("sig");
  if (!exp || !sig) {
    const url = await createDownloadUrl(user.id, id);
    if (!url) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.redirect(new URL(url, req.nextUrl.origin), { status: 303 });
  }
  if (storageDriver() === "s3" || !verifyDownloadToken(user.id, id, Number(exp), sig)) {
    return NextResponse.json({ error: "This download link has expired." }, { status: 403 });
  }
  const doc = await withUserScope(
    user.id,
    async (tx) =>
      (
        await tx
          .select()
          .from(userDocuments)
          .where(and(eq(userDocuments.id, id), documentReadableBy(user.id)))
          .limit(1)
      )[0],
  );
  if (!doc) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const bytes = await readObject(user.id, doc.id, doc.storageKey);
  if (!bytes) return NextResponse.json({ error: "File unavailable." }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="${safeFileName(doc.originalFileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
