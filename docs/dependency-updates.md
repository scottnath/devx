# Dependency updates

`@scottnath/devx` exists to hand the same dependency versions to every consumer repo, so keeping them current is the main maintenance job here. Updates are made by hand, in a pull request, so whoever makes one reads the release notes of what moved and fixes what breaks in the same change.

## Steps

1. **Find what is out of date:** `npm outdated`. For each direct dependency, read its release notes and migration guide, especially for majors and 0.x packages.
2. **Check peer ranges** before choosing a version: `npm view <pkg>@latest peerDependencies`. A version that another dependency's peer range rejects stays where it is (see [Currently held back](#currently-held-back)).
3. **Pin exact versions** in `package.json` (`"astro": "7.5.0"`, no `^`), then `npm install`. Do not use `--force` or `--legacy-peer-deps`: consumers would inherit the broken resolution.
4. **Fix and verify:** `npm run verify` must pass. Make code, config, and doc changes the new versions need in the same pull request, as separate commits.
5. **Commit** with the dependency list in the body (below), push, and check Chromatic: accept intended visual changes; a play-function error is always a regression.
6. **Merge without squashing** (see [Why not squash](#why-not-squash)).

## The commit message

```
:arrow_up: Update dependencies

Dependencies:
- @atproto/api: 0.20.44 → 0.31.0
- astro: 7.3.4 → 7.4.10
- zod: 4.6.5 → 4.6.7

Verified: npm run verify
```

One `- name: from → to` line per changed direct dependency (`- name: added at 1.0.0` and `- name: removed (was 1.0.0)` also work). Do not reword them: [`release-notes.mjs`](../release-notes.mjs) parses these lines out of the commit body when semantic-release builds the release notes, producing:

```markdown
## ⬆️ Dependency Updates
- [`abc1234`](…) Update dependencies
    - `@atproto/api` 0.20.44 → 0.31.0
    - `astro` 7.3.4 → 7.4.10
    - `zod` 4.6.5 → 4.6.7
```

Because the template lives in the shared release preset, consumer repos get the same behaviour.

## Choosing the release type

⬆️ `:arrow_up:` is a **patch** release.

- **Stay on ⬆️** when consumers are insulated — the package is only used inside devx (`@atproto/api` behind `atproto/`), or tests and builds show no consumer-visible change.
- **Use 💥** when consumers will have to change something: a new Astro or Storybook major, a raised Node requirement, a removed config option, a required config addition. Say what they must change in the commit body.

Dependency lines are rendered under whichever section the commit lands in, so a 💥 update still lists its packages.

## When something breaks

- **`@storybook-astro/*` or `storybook` updates** — if the build or pre-render check fails, see [storybook/README.md](../storybook/README.md#static-build). If Chromatic reports a play-function failure, run `npm run storybook` and open the story's Interactions panel.
- **`gitmojis` updates** — `extract:rules` may rewrite the docs. Commit the regenerated files with the update.

## Why not squash

semantic-release reads each commit on `main`. A squash merge replaces the ⬆️ commit with the pull request title, so the release type can change and the dependency list is gone from the changelog. Merge dependency pull requests with a merge commit or a rebase merge.

## Currently held back

| Package | Held at | Latest | Why |
|---------|---------|--------|-----|
| `typescript` | 6.0.3 | 7.0.2 | Peer ranges: `@astrojs/check` and `@storybook-astro/framework` require `^5.0.0 \|\| ^6.0.0` |
| `semantic-release` | 25.0.9 | 26.0.2 | Peer range: `semantic-release-gitmoji` 1.6.9 (the release preset's core plugin) requires `<26` |

Remove a row when the block clears.
