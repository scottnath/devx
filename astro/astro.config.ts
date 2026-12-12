import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://scottnath.github.io',
  base: '/devx',
  vite: {
    assetsInclude: ['**/*.md'],
    // @storybook-astro/framework 2 pre-renders stories with `astro build`, which
    // runs in Vite's `prerender` environment. The framework only marks itself
    // `ssr.noExternal`, so without this its runtime stays external and Node
    // fails on its `virtual:` imports. See storybook/README.md ("Static build").
    environments: {
      prerender: { resolve: { noExternal: ['@storybook-astro/framework'] } },
    },
    server: {
      fs: {
        allow: ['..'],
      },
    },
  },
});
