import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq, or, sql } from "drizzle-orm";
import { unzipSync } from "fflate";
import { userDocumentBlobs, userDocuments } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";

/**
 * Private document storage.
 *
 * Drivers
 *  - "s3":       any S3-compatible bucket (AWS S3, Cloudflare R2, Supabase Storage S3 API).
 *                Downloads use short-lived presigned URLs.
 *  - "database": bytes stored in `user_document_blobs` (RLS-protected). Downloads use an
 *                HMAC-signed, expiring, user-bound URL served by /api/documents/[id]/download.
 *  - "local":    filesystem under .data/storage — development and tests only.
 *
 * Object keys are random and never exposed as permanent public URLs. Every download re-checks
 * ownership server-side.
 */

export type StorageDriver = "s3" | "database" | "local";

export const MAX_DOCUMENT_BYTES = Number(process.env.DOCUMENT_MAX_BYTES || 4 * 1024 * 1024);

export const ALLOWED_TYPES: Record<string, { mime: string[]; label: string }> = {
  pdf: { mime: ["application/pdf"], label: "PDF" },
  docx: {
    mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    label: "Word (.docx)",
  },
  png: { mime: ["image/png"], label: "PNG image" },
  jpg: { mime: ["image/jpeg"], label: "JPEG image" },
  jpeg: { mime: ["image/jpeg"], label: "JPEG image" },
};

export function storageDriver(): StorageDriver {
  const explicit = process.env.STORAGE_DRIVER as StorageDriver | undefined;
  if (explicit === "s3" || explicit === "database" || explicit === "local") return explicit;
  if (process.env.STORAGE_S3_BUCKET && process.env.STORAGE_S3_ACCESS_KEY_ID) return "s3";
  return "database";
}

// ── Validation ──────────────────────────────────────────────────────────────

export type ValidatedFile = { ext: string; mime: string; size: number; sha256: string };

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

function sniffMatches(ext: string, bytes: Uint8Array): boolean {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  switch (ext) {
    case "pdf":
      return starts([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "png":
      return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
    case "jpeg":
      return starts([0xff, 0xd8, 0xff]);
    case "docx": {
      if (!starts([0x50, 0x4b, 0x03, 0x04])) return false;
      try {
        const names = Object.keys(
          unzipSync(bytes, {
            // Entries are inflated only up to a fixed size, so a small crafted archive cannot
            // expand into gigabytes of memory.
            filter: (f) =>
              (f.name === "word/document.xml" || f.name === "[Content_Types].xml") &&
              f.originalSize <= 20 * 1024 * 1024,
          }),
        );
        return names.includes("word/document.xml") && names.includes("[Content_Types].xml");
      } catch {
        return false;
      }
    }
    default:
      return false;
  }
}

/** Validate extension, declared MIME type, size and actual content signature. */
export function validateUpload(
  fileName: string,
  declaredMime: string,
  bytes: Uint8Array,
): ValidatedFile {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  const allowed = ALLOWED_TYPES[ext];
  if (!allowed)
    throw new FileValidationError(
      "Unsupported file type. Upload a PDF, Word (.docx), PNG or JPEG file.",
    );
  if (!allowed.mime.includes(declaredMime))
    throw new FileValidationError("The file's type does not match its extension.");
  if (bytes.byteLength === 0) throw new FileValidationError("The file is empty.");
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new FileValidationError(
      `Files must be ${Math.floor(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB or smaller.`,
    );
  }
  if (!sniffMatches(ext, bytes))
    throw new FileValidationError(
      "The file's contents do not look like a valid " + allowed.label + ".",
    );
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  return { ext, mime: allowed.mime[0]!, size: bytes.byteLength, sha256 };
}

/** Safe display file name (no path components, limited charset/length). */
export function safeFileName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, 120);
  return base || "document";
}

export function newStorageKey(userId: string, ext: string): string {
  // The user id prefix scopes bulk deletion; the random part makes keys unguessable.
  return `u/${crypto.createHash("sha256").update(userId).digest("hex").slice(0, 24)}/${crypto.randomUUID()}.${ext}`;
}

// ── S3 driver ───────────────────────────────────────────────────────────────

async function s3() {
  const { S3Client } = await import("@aws-sdk/client-s3");
  return new S3Client({
    region: process.env.STORAGE_S3_REGION ?? "auto",
    endpoint: process.env.STORAGE_S3_ENDPOINT || undefined,
    forcePathStyle: process.env.STORAGE_S3_FORCE_PATH_STYLE === "1",
    credentials: {
      accessKeyId: process.env.STORAGE_S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.STORAGE_S3_SECRET_ACCESS_KEY ?? "",
    },
  });
}

const bucket = () => {
  const b = process.env.STORAGE_S3_BUCKET;
  if (!b) throw new Error("STORAGE_S3_BUCKET is not configured");
  return b;
};

// ── Local driver ────────────────────────────────────────────────────────────

const LOCAL_ROOT = path.resolve(
  /* turbopackIgnore: true */ process.cwd(),
  process.env.STORAGE_LOCAL_DIR || ".data/storage",
);

function localPath(key: string): string {
  const p = path.resolve(LOCAL_ROOT, key);
  if (!p.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid storage key");
  return p;
}

// ── Operations ──────────────────────────────────────────────────────────────

/** Store bytes for a document row that the caller has already created for `userId`. */
export async function putObject(
  userId: string,
  documentId: string,
  key: string,
  bytes: Uint8Array,
  mime: string,
) {
  const driver = storageDriver();
  if (driver === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (
      await s3()
    ).send(
      new PutObjectCommand({
        Bucket: bucket(),
        Key: key,
        Body: bytes,
        ContentType: mime,
        ServerSideEncryption: process.env.STORAGE_S3_SSE === "0" ? undefined : "AES256",
      }),
    );
  } else if (driver === "database") {
    await withUserScope(userId, (tx) =>
      tx.insert(userDocumentBlobs).values({ documentId, userId, content: Buffer.from(bytes) }),
    );
  } else {
    const p = localPath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, bytes);
  }
}

export async function deleteObject(userId: string, documentId: string, key: string) {
  const driver = storageDriver();
  if (driver === "s3") {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await s3()).send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  } else if (driver === "database") {
    await withUserScope(userId, (tx) =>
      tx.delete(userDocumentBlobs).where(eq(userDocumentBlobs.documentId, documentId)),
    );
  } else {
    await fs.rm(localPath(key), { force: true });
  }
}

/** Remove every stored object for a user (account deletion). */
export async function deleteAllUserObjects(userId: string) {
  const docs = await getDb()
    .select({ id: userDocuments.id, key: userDocuments.storageKey })
    .from(userDocuments)
    .where(eq(userDocuments.userId, userId));
  for (const d of docs) {
    try {
      await deleteObject(userId, d.id, d.key);
    } catch (err) {
      console.error("Failed to delete stored object during account deletion", {
        documentId: d.id,
        error: err instanceof Error ? err.message : "unknown",
      });
    }
  }
}

// ── Signed download URLs ────────────────────────────────────────────────────

const DOWNLOAD_TTL_SECONDS = 60;

function signingSecret(): string {
  const s = process.env.DOCUMENT_URL_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("DOCUMENT_URL_SECRET (or BETTER_AUTH_SECRET) must be set");
  return s;
}

export function signDownloadToken(userId: string, documentId: string, expiresAt: number): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`${userId}:${documentId}:${expiresAt}`)
    .digest("base64url");
}

export function verifyDownloadToken(
  userId: string,
  documentId: string,
  expiresAt: number,
  token: string,
): boolean {
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(signDownloadToken(userId, documentId, expiresAt));
  const given = Buffer.from(token);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/**
 * True for the document's owner, or for an advisor the owner has granted this one document to
 * (an active relationship and an unrevoked grant; see app_has_share in
 * drizzle/0016_advising.sql). Used together with RLS, never instead of it.
 */
export function documentReadableBy(userId: string) {
  return or(
    eq(userDocuments.userId, userId),
    sql`app_has_share(${userDocuments.userId}, 'document', ${userDocuments.id})`,
  );
}

/**
 * Create a short-lived download URL for a document the user owns, or one the owner shared with
 * them as their advisor. Access is checked here (through RLS) and again when the URL is used, so
 * a URL stops working as soon as the grant is revoked.
 */
export async function createDownloadUrl(
  userId: string,
  documentId: string,
): Promise<string | null> {
  const doc = await withUserScope(
    userId,
    async (tx) =>
      (
        await tx
          .select()
          .from(userDocuments)
          .where(and(eq(userDocuments.id, documentId), documentReadableBy(userId)))
          .limit(1)
      )[0],
  );
  if (!doc) return null;
  const driver = storageDriver();
  if (driver === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    return getSignedUrl(
      await s3(),
      new GetObjectCommand({
        Bucket: bucket(),
        Key: doc.storageKey,
        ResponseContentDisposition: `attachment; filename="${safeFileName(doc.originalFileName)}"`,
        ResponseContentType: doc.mimeType,
      }),
      { expiresIn: DOWNLOAD_TTL_SECONDS },
    );
  }
  const exp = Math.floor(Date.now() / 1000) + DOWNLOAD_TTL_SECONDS;
  return `/api/documents/${doc.id}/download?exp=${exp}&sig=${signDownloadToken(userId, doc.id, exp)}`;
}

/** Read bytes for the database/local drivers (after the route has verified the signature). */
export async function readObject(
  userId: string,
  documentId: string,
  key: string,
): Promise<Buffer | null> {
  const driver = storageDriver();
  if (driver === "database") {
    const row = await withUserScope(
      userId,
      async (tx) =>
        (
          await tx
            .select({ content: userDocumentBlobs.content })
            .from(userDocumentBlobs)
            .where(eq(userDocumentBlobs.documentId, documentId))
            .limit(1)
        )[0],
    );
    return row?.content ?? null;
  }
  if (driver === "local") {
    try {
      return await fs.readFile(localPath(key));
    } catch {
      return null;
    }
  }
  return null;
}
