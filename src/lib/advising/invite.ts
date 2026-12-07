import { randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export const INVITE_CODE_RE = /^[A-Z0-9]{8,16}$/;

/** A cryptographically random invite code of `length` (8–16) characters from A–Z and 0–9. */
export function generateInviteCode(length = 10): string {
  if (!Number.isInteger(length) || length < 8 || length > 16)
    throw new RangeError("Invite codes are 8 to 16 characters");
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** What a student typed → the stored form (upper case, spaces and dashes removed), or null. */
export function normalizeInviteCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]+/g, "");
  return INVITE_CODE_RE.test(s) ? s : null;
}
