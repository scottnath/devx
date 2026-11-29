#!/usr/bin/env node
/**
 * Fails when the static Storybook build is missing pre-rendered HTML for any story.
 *
 * @storybook-astro renders Astro stories at build time. When it cannot (for example
 * a story's `component` is hidden from the indexer, or `.storybook/preview.ts`
 * cannot load in Node), `storybook build` still succeeds and the stories only fail
 * when opened — which is what Chromatic would snapshot. Runs in `npm run verify`.
 *
 *   node scripts/check-storybook-static.mjs [dir]   (default astro/storybook-static)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {{ entries?: Record<string, { type?: string, id: string }> }} index Storybook index.json
 * @param {Record<string, string>} prerendered astro-prerendered-stories.json
 * @returns {{ total: number, missing: string[] }}
 */
export function findMissingPrerenders(index, prerendered) {
  const stories = Object.values(index?.entries ?? {}).filter((entry) => entry.type === 'story');
  const missing = stories
    .filter((story) => typeof prerendered?.[story.id] !== 'string' || prerendered[story.id].trim() === '')
    .map((story) => story.id);
  return { total: stories.length, missing };
}

if (import.meta.main) {
  const dir = process.argv[2] ?? 'astro/storybook-static';
  const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const { total, missing } = findMissingPrerenders(
    read('index.json'),
    read('astro-prerendered-stories.json'),
  );
  if (total === 0) {
    console.error(`✖ No stories found in ${dir}/index.json`);
    process.exit(1);
  }
  if (missing.length > 0) {
    console.error(`✖ ${missing.length} of ${total} stories have no pre-rendered HTML:`);
    for (const id of missing) console.error(`  - ${id}`);
    console.error('See storybook/README.md ("Static build").');
    process.exit(1);
  }
  console.log(`✔ All ${total} stories are pre-rendered in ${dir}`);
}
