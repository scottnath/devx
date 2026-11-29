import type { AtprotoSyncConfig } from '@scottnath/devx/atproto';

/**
 * Publish built pages instead of markdown. Copy to your repo root as
 * `atproto.config.ts` and run `snath-devx atproto sync` after the site build.
 */
export default {
  siteUrl: 'https://example.com',
  identifier: process.env.ATP_IDENTIFIER,
  html: {
    dir: 'dist',
    // One document per matching page.
    include: ['guides/*/index.html'],
    // Leave out duplicate or alias pages.
    exclude: ['guides/legacy/**'],
    // Element whose text becomes the record's textContent (default 'main').
    contentSelector: 'main',
    // Selectors inside it to leave out of textContent.
    contentExclude: ['nav'],
  },
  publication: {
    name: 'Example Guides',
    description: 'Guides from example.com',
    iconPath: 'public/images/publication-icon.png',
  },
} satisfies AtprotoSyncConfig;
