import { gunzipSync, gzipSync } from "node:zlib";

/**
 * Archived snapshot bytes (`source_snapshots.raw_content`).
 *
 * Text pages are stored gzip-compressed: HTML shrinks several times further than Postgres's own
 * TOAST compression, which matters on a 0.5 GB database. Binary formats (PDF, XLSX) are already
 * compressed and are stored as fetched. Older rows hold plain bytes, so readers go through
 * `unpackSnapshotBytes`, which recognises the gzip header and leaves anything else alone.
 */
const TEXT_TYPES = /html|text|json|xml|csv/i;

export function packSnapshotBytes(body: Buffer, contentType: string | null | undefined): Buffer {
  return contentType && TEXT_TYPES.test(contentType) ? gzipSync(body, { level: 9 }) : body;
}

export function unpackSnapshotBytes(raw: Buffer): Buffer;
export function unpackSnapshotBytes(raw: Buffer | null | undefined): Buffer | null;
export function unpackSnapshotBytes(raw: Buffer | null | undefined): Buffer | null {
  if (!raw) return null;
  return raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
}
