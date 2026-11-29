import { createHash } from 'node:crypto';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** RFC 4648 base32, lowercase, unpadded (multibase `b`). */
function base32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/**
 * The CID a PDS assigns to an uploaded blob: CIDv1, `raw` codec, sha2-256,
 * base32. Lets the sync tell whether a local image is already the stored blob
 * without uploading it again.
 */
export function blobCid(bytes: Uint8Array): string {
  const digest = createHash('sha256').update(bytes).digest();
  // version 1, raw codec 0x55, sha2-256 0x12, 32-byte digest
  const cid = new Uint8Array([0x01, 0x55, 0x12, 0x20, ...digest]);
  return `b${base32(cid)}`;
}
