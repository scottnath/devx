# storybook/

Storybook preview helper for Astro projects, exported as `@scottnath/devx/storybook/preview`. It builds on [`@storybook-astro/framework`](https://www.npmjs.com/package/@storybook-astro/framework)'s `definePreview`, so each consumer's `.storybook/preview.ts` is one line.

| File | Responsibility |
|------|----------------|
| `preview.ts` | `defineAstroPreview(input)` — the framework's `definePreview` plus default control matchers (`color`, `date`). Also exports `astroParameters`, `render`, `renderToCanvas` for compatibility |

Consumer usage (also in the root README):

```ts
// .storybook/preview.ts
import { defineAstroPreview } from '@scottnath/devx/storybook/preview';

export default defineAstroPreview({ parameters: { layout: 'centered' } });
```

Stories then use `preview.meta({...})` and `meta.story({...})`. Working example: [astro/src/components/Welcome.stories.ts](../astro/src/components/Welcome.stories.ts).

## Interaction tests

Follow [Storybook's interaction testing guide](https://storybook.js.org/docs/writing-tests/interaction-testing): give each story a `play` function and import `expect`, `fn`, `userEvent` from `storybook/test`. That module is built into Storybook 10; the `@storybook/test` package is the Storybook 8 version and is deprecated.

Play functions run:

- in the Storybook UI, in each story's Interactions panel (`npm run storybook`);
- in Chromatic, on every push, against the static build. A play function that throws fails the Chromatic build.

There is no command-line runner. Storybook's own CLI runner is the Vitest addon, which this repo does not use.

## Static build

`storybook build` pre-renders every Astro story to HTML at build time; the static Storybook only serves that HTML. When pre-rendering fails, **the build still succeeds** and each story errors with "No prerendered HTML was found" when opened. `npm run verify` therefore runs `npm run check:storybook` ([`scripts/check-storybook-static.mjs`](../scripts/check-storybook-static.mjs)) after the build.

Known causes:

- **A cast on `component`** (`component: X as unknown as AstroComponentFactory`). Storybook's indexer only records a component it can see as a plain identifier, and stories without a recorded component are skipped. Write `component: X`. The framework's `Preview` type accepts Astro components without a cast.
- **`.storybook/preview.ts` cannot load in Node.** Pre-rendering evaluates it outside Vite, so anything it imports must not pull in `astro:` or `virtual:` modules at module scope. This is why `preview.ts` builds on the framework's `definePreview`, which loads the renderer lazily, instead of importing `@storybook-astro/renderer/entry-preview` directly.

After any `@storybook-astro/*` or `storybook` update, the pre-render check covers the static build, and Chromatic's run covers rendering and play functions.

The build prints `[ERROR] Failed to create the dev server app: transport was disconnected` while shutting down its pre-render server. It is harmless as long as the pre-render check passes.

## Compatibility exports

`astroParameters`, `render` and `renderToCanvas` were re-exports of the renderer's preview entry. They are kept so existing imports work, but `render` and `renderToCanvas` now load the renderer on first call; `render` returns a promise. `defineAstroPreview` wires up rendering itself, so new code does not need them.
