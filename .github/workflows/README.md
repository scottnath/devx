# .github/workflows/

| Workflow | Trigger | Does |
|----------|---------|------|
| `ci.yml` | Pull requests; manual | **verify**: `npm ci` → `npm run verify` (rules, unit tests, typecheck, site build, Storybook build, pre-render check); also fails if generated docs are out of date. **actionlint**: lints every workflow file, including shellcheck on each `run:` script |
| `chromatic.yml` | Every push; manual | Chromatic's documented setup: `npm ci` → `chromaui/action`, which builds Storybook, snapshots every story and runs its play function |
| `release.yml` | Push to `main`; manual | `npm ci` → `npm run verify` → `npx semantic-release`: version from gitmoji commits, GitHub Release, publish `@scottnath/devx` to GitHub Packages |
| `deploy-pages.yml` | Push to `main` touching `astro/**`, `README.md`, `package.json`, `package-lock.json`; manual | Build the reference site and deploy to GitHub Pages |
| `deps-update.yml` | Daily at 09:17 UTC; manual | If any direct dependency has an update: `npm run deps:update` (doctor mode, every upgrade checked by `npm run verify`), commit to `deps/update`, open or refresh the pull request, then start `ci.yml` and `chromatic.yml` on that branch. See [docs/dependency-updates.md](../../docs/dependency-updates.md) |

All of them read the Node version from `.nvmrc`.

## Secrets and settings

| Needed for | What | Where |
|------------|------|-------|
| `chromatic.yml` | `CHROMATIC_PROJECT_TOKEN` repository secret | Chromatic → project → Manage → Configure |
| `deps-update.yml` opening pull requests | "Allow GitHub Actions to create and approve pull requests" | Repository Settings → Actions → General → Workflow permissions |

Everything else uses the built-in `GITHUB_TOKEN`: `packages: write` to publish, `contents: write` for releases, tags and the `deps/update` branch, `pull-requests: write` for the dependency PR, `actions: write` to start CI and Chromatic.

## Chromatic

`chromatic.yml` is Chromatic's [GitHub Actions example](https://www.chromatic.com/docs/github-actions) with no extra options. Chromatic runs the root `build-storybook` script with `--output-dir` appended, which is why that script ends in `--`. Changes and errors are reviewed in Chromatic.

## Why the dependency job starts CI and Chromatic itself

Pushes and pull requests made with `GITHUB_TOKEN` do not trigger other workflows, so the `deps/update` pull request would otherwise have no checks. `workflow_dispatch` is the one event `GITHUB_TOKEN` may trigger, so the job runs `gh workflow run` for `ci.yml` and `chromatic.yml` on `deps/update`. The runs report on the branch's head commit and show on the pull request.

## actionlint

The `actionlint` job in `ci.yml` checks workflow syntax, expressions, action inputs, and the shell in every `run:` step (via shellcheck). It is pinned to a version in `ci.yml`; ncu does not update it, so bump both version strings there by hand.

To run it locally before pushing a workflow change, install [actionlint](https://github.com/rhysd/actionlint) and shellcheck, then run `actionlint` from the repo root. When a shellcheck finding is intended, silence that one line with a `# shellcheck disable=SCxxxx # reason` comment above it.

## Notes

- `release.yml` runs on every push to `main`. Whether a release happens depends on the commits: see [docs/release.md](../../docs/release.md).
- A release that only changes dependencies still publishes — that is the point of the package.
- Workflow-only commits should use 👷 `:construction_worker:`, which does not trigger a release.
