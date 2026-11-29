import { describe, it } from 'node:test';
import assert from 'node:assert';
import { blobCid } from './cid.js';

describe('blobCid', () => {
  // Expected values from @atproto/lex-data cidForRawBytes (what a PDS assigns).
  it('matches the PDS blob CID for empty input', () => {
    assert.strictEqual(blobCid(new Uint8Array()), 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku');
  });

  it('matches the PDS blob CID for text bytes', () => {
    assert.strictEqual(
      blobCid(new TextEncoder().encode('hello world')),
      'bafkreifzjut3te2nhyekklss27nh3k72ysco7y32koao5eei66wof36n5e',
    );
  });

  it('matches the PDS blob CID for binary bytes', () => {
    const bytes = new Uint8Array(1000).map((_, i) => i % 251);
    assert.strictEqual(blobCid(bytes), 'bafkreicojquuwmy7piqjti3zx3buxh47ya64i2vumxmzr5gwqpnfgsd6nu');
  });
});
