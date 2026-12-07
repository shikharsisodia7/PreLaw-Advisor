import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * One-time invitation link tokens (drizzle/0027_invitation_token.sql). 32 random bytes,
 * base64url (43 characters). Only the SHA-256 hex digest is stored; the database hashes the
 * token it is given the same way (app_invitation_token_hash) and compares. Never log a token.
 */
export const INVITATION_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function isInvitationToken(v: unknown): v is string {
  return typeof v === "string" && INVITATION_TOKEN_RE.test(v);
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateInvitationToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInvitationToken(token) };
}
