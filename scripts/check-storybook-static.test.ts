import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findMissingPrerenders } from './check-storybook-static.mjs';

const index = {
  entries: {
    'a--one': { type: 'story', id: 'a--one' },
    'a--two': { type: 'story', id: 'a--two' },
    'a--docs': { type: 'docs', id: 'a--docs' },
  },
};

describe('findMissingPrerenders', () => {
  it('passes when every story has HTML, ignoring docs entries', () => {
    assert.deepEqual(findMissingPrerenders(index, { 'a--one': '<p>1</p>', 'a--two': '<p>2</p>' }), {
      total: 2,
      missing: [],
    });
  });

  it('lists stories with no or empty HTML', () => {
    assert.deepEqual(findMissingPrerenders(index, { 'a--one': '  ' }), {
      total: 2,
      missing: ['a--one', 'a--two'],
    });
  });

  it('handles an empty build', () => {
    assert.deepEqual(findMissingPrerenders({}, {}), { total: 0, missing: [] });
  });
});
