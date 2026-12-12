# .github/workflows/

| Workflow | Trigger | Does |
|----------|---------|------|
| `ci.yml` | Pull requests; manual | **verify**: `npm ci` → `npm run verify` (rules, unit tests, typecheck, site build, Storybook build, pre-render check); also fails if generated docs are out of date. **actionlint**: lints every workflow file, including shellcheck on each `run:` script |
| `chromatic.yml` | Every push; manual | Chromatic's documented setup: `npm ci` → `chromaui/action`, which builds Storybook, snapshots every story and runs its play function |
| `release.yml` | Push to `main`; manual | `npm ci` → `npm run verify` → `npx semantic-release`: version from gitmoji commits, GitHub Release, publish `@scottnath/devx` to GitHub Packages |
| `deploy-pages.yml` | Push to `main` touching `astro/**`, `README.md`, `package.json`, `package-lock.json`; manual | Build the reference site and deploy to GitHub Pages |

All of them read the Node version from `.nvmrc`.

## Secrets and settings

| Needed for | What | Where |
|------------|------|-------|
| `chromatic.yml` | `CHROMATIC_PROJECT_TOKEN` repository secret | Chromatic → project → Manage → Configure |

Everything else uses the built-in `GITHUB_TOKEN`: `packages: write` to publish, `contents: write` for releases and tags.

## Chromatic

`chromatic.yml` is Chromatic's [GitHub Actions example](https://www.chromatic.com/docs/github-actions) with no extra options. Chromatic runs the root `build-storybook` script with `--output-dir` appended, which is why that script ends in `--`. Changes and errors are reviewed in Chromatic.

## actionlint

The `actionlint` job in `ci.yml` checks workflow syntax, expressions, action inputs, and the shell in every `run:` step (via shellcheck). It is pinned to a version in `ci.yml`; bump both version strings there by hand.

To run it locally before pushing a workflow change, install [actionlint](https://github.com/rhysd/actionlint) and shellcheck, then run `actionlint` from the repo root. When a shellcheck finding is intended, silence that one line with a `# shellcheck disable=SCxxxx # reason` comment above it.

## Notes

- `release.yml` runs on every push to `main`. Whether a release happens depends on the commits: see [docs/release.md](../../docs/release.md).
- A release that only changes dependencies still publishes — that is the point of the package.
- Workflow-only commits should use 👷 `:construction_worker:`, which does not trigger a release.
