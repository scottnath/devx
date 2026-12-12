# scripts/

Maintenance scripts for this repo. Plain Node ES modules with no dependencies beyond what devx already ships. The directory is published, because `extract-release-rules.mjs` runs in `prepublishOnly`.

| Script | npm script | Purpose |
|--------|-----------|---------|
| `extract-release-rules.mjs` | `npm run extract:rules` | Generates `docs/gitmoji-rules.md` and `docs/how-to-write-a-commit.md` from [`release-rules.mjs`](../release-rules.mjs) |
| `check-storybook-static.mjs` | `npm run check:storybook` (part of `verify`) | Fails when any story in the static Storybook has no pre-rendered HTML |

## check-storybook-static.mjs

`storybook build` exits 0 even when `@storybook-astro` pre-renders nothing; the stories then fail only when opened, which is what Chromatic would snapshot. This script compares `astro/storybook-static/index.json` with `astro-prerendered-stories.json` and lists every story missing HTML. Pass another directory as the first argument to check a different build.

## extract-release-rules.mjs

Reads the rule lists from `release-rules.mjs`, looks up each emoji's description in the `gitmojis` package, and writes two files:

- `docs/gitmoji-rules.md` — fully generated.
- `docs/how-to-write-a-commit.md` — `docs/how-to-write-a-commit.template.md` with the block between `<!-- EMOJI_SECTION_START -->` and `<!-- EMOJI_SECTION_END -->` replaced.

To change which emoji trigger which release, edit `release-rules.mjs` and re-run. To change the surrounding prose, edit the template and re-run. Never edit the two outputs directly. `npm run verify` runs this script, so a broken rule file fails CI and the release.

