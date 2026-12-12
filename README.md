# @scottnath/devx

Shared dev tooling for scottnath repositories: semantic-release with gitmoji, Astro, Storybook for Astro, and Chromatic visual tests.

Install as a devDependency from [GitHub Packages](https://github.com/scottnath/devx/packages). Tooling packages are bundled in `dependencies` and install transitively. Add `typescript` explicitly in your repo — it is not transitive.

**`.npmrc`:**

```
@scottnath:registry=https://npm.pkg.github.com
```

**Install:**

```bash
npm install -D @scottnath/devx
```

In GitHub Actions, use `registry-url: https://npm.pkg.github.com`, `scope: '@scottnath'`, and `NODE_AUTH_TOKEN` (typically `secrets.GITHUB_TOKEN` with `packages: read`).

## semantic-release

Two presets:

- `@scottnath/devx` — changelog + GitHub release (non-npm repos)
- `@scottnath/devx/npm` — adds GitHub Packages publish

**GitHub-only release** (`release.config.mjs`):

```javascript
/** @type {import('semantic-release').GlobalConfig} */
export default { extends: '@scottnath/devx' };
```

**GitHub Packages publish** (`release.config.mjs`):

```javascript
/** @type {import('semantic-release').GlobalConfig} */
export default { extends: '@scottnath/devx/npm' };
```

Add `@scottnath/devx` as a devDependency. All semantic-release plugins come transitively.

Release notes group commits into Breaking Changes, New Features, Bug Fixes, Critical Hotfixes, Security Issues, and Dependency Updates. Commit body lines of the form `- name: 1.0.0 → 1.1.0` are listed under their commit, so a dependency bump shows exactly what moved. Details: [docs/release.md](docs/release.md).

## Astro (TypeScript)

`astro`, `@astrojs/check`, Storybook packages, etc. come transitively via `@scottnath/devx`. Add `typescript` to your repo `devDependencies`.

**Root `package.json` (workspace example):**

```json
{
  "private": true,
  "type": "module",
  "workspaces": ["site"],
  "scripts": {
    "start": "npm run dev -w site",
    "dev": "npm run dev -w site",
    "build": "npm run build -w site",
    "preview": "npm run preview -w site",
    "typecheck": "npm run typecheck -w site",
    "storybook": "npm run storybook -w site",
    "build-storybook": "npm run build-storybook -w site --"
  },
  "devDependencies": {
    "@scottnath/devx": "^2.0.0",
    "typescript": "^6.0.3"
  },
  "engines": { "node": ">=26.0.0" }
}
```

**Site workspace `package.json` (scripts only):**

```json
{
  "name": "site",
  "type": "module",
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "typecheck": "astro check",
    "storybook": "storybook dev -p 6006",
    "build-storybook": "storybook build"
  }
}
```

**`astro.config.ts`:**

```typescript
import { defineConfig } from 'astro/config';

export default defineConfig({});
```

**`tsconfig.json`:**

```json
{
  "extends": "astro/tsconfigs/strict",
  "include": [".astro/types.d.ts", "**/*"],
  "exclude": ["dist"]
}
```

## Storybook for Astro (TypeScript)

**`.storybook/main.ts`:**

```typescript
import { defineMain } from '@storybook-astro/framework/node';

export default defineMain({
  stories: ['../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  framework: {
    name: '@storybook-astro/framework',
    options: {},
  },
});
```

**`.storybook/preview.ts`:**

```typescript
import { defineAstroPreview } from '@scottnath/devx/storybook/preview';

export default defineAstroPreview({});
```

**`astro.config.ts`** — required for `storybook build`. `@storybook-astro/framework` 2 pre-renders stories with `astro build`, and on Astro 7 its runtime must be bundled into the `prerender` environment or the build fails with `ERR_UNSUPPORTED_ESM_URL_SCHEME ... 'virtual:'`:

```typescript
import { defineConfig } from 'astro/config';

export default defineConfig({
  vite: {
    environments: {
      prerender: { resolve: { noExternal: ['@storybook-astro/framework'] } },
    },
  },
});
```

Optional: pass Storybook preview options (merged with Astro defaults):

```typescript
export default defineAstroPreview({
  parameters: {
    layout: 'centered',
  },
});
```

**Example story (`src/components/Welcome.stories.ts`):**

```typescript
import { expect } from 'storybook/test';
import preview from '../../.storybook/preview';
import Welcome from './Welcome.astro';

const meta = preview.meta({
  title: 'Components/Welcome',
  component: Welcome,
});

export const Default = meta.story({
  args: {
    name: 'Storybook',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Welcome, Storybook!')).toBeVisible();
  },
});
```

Import `expect` (and `fn`, `userEvent`, …) from `storybook/test`. In Storybook 10 that is built in; the old `@storybook/test` package is deprecated. Write `component: Welcome` with no type cast — a cast hides the component from Storybook's indexer and the story will not pre-render in the static build.

## Interaction tests

Write a `play` function on each story, as in the example above ([Storybook: interaction tests](https://storybook.js.org/docs/writing-tests/interaction-testing)). Play functions run in the Storybook UI's Interactions panel while you work, and in Chromatic on every push, which fails the build when one throws.

## Visual tests with Chromatic

The `chromatic` CLI comes with devx. Create a project at [chromatic.com](https://www.chromatic.com/start), add its token as the `CHROMATIC_PROJECT_TOKEN` repository secret, and add Chromatic's documented workflow as `.github/workflows/chromatic.yml`:

```yaml
name: 'Chromatic'

on: push

jobs:
  chromatic:
    name: Run Chromatic
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v6
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v6
        with:
          node-version-file: .nvmrc
      - name: Install dependencies
        run: npm ci
      - name: Run Chromatic
        uses: chromaui/action@latest
        with:
          projectToken: ${{ secrets.CHROMATIC_PROJECT_TOKEN }}
```

Chromatic runs your `build-storybook` script with `--output-dir <temp dir>` appended, so that script must pass extra arguments through to `storybook build`. In an npm-workspaces layout, end it with `--`: `"build-storybook": "npm run build-storybook -w site --"`. Run it by hand with `npx chromatic --project-token <token>`.

## Test runner

A small wrapper around Node's built-in `node:test` runner for unit tests — no Jest or Vitest.

**`test.config.js`:**

```javascript
import { runNodeTests } from '@scottnath/devx/test-runner';

runNodeTests({ testDir: 'src' });
```

**`package.json` script:**

```json
"test": "node --import tsx test.config.js --coverage"
```

Finds `*.test.ts` files under `testDir` and runs them with the spec reporter. Options: [test/README.md](test/README.md).

## Gitmoji commits

Repos using `@scottnath/devx` use [Gitmoji](https://gitmoji.dev) commit messages for semantic-release.

```
<emoji> Short description

Optional body
```

See [docs/gitmoji-rules.md](docs/gitmoji-rules.md) and [docs/how-to-write-a-commit.md](docs/how-to-write-a-commit.md).

Regenerate docs: `npm run extract:rules`

## AT Protocol (Astro + atmosphere)

Implementation guide for devx Astro sites on the atmosphere: [docs/atproto.md](docs/atproto.md). Design history and tooling survey: [docs/history/atproto.md](docs/history/atproto.md).

### Quick start

1. Copy [docs/atproto-examples/atproto.config.example.ts](docs/atproto-examples/atproto.config.example.ts) → `atproto.config.ts`
2. Add blog content under `src/content/blog/` (see [content.config.example.ts](docs/atproto-examples/content.config.example.ts))
3. Set `public/.well-known/atproto-did` to your DID
4. Add credentials via environment variables or a `.env` file in the project root
5. Run:

```bash
# via CLI (after npm install -D @scottnath/devx)
npx snath-devx atproto sync

# dry run
npx snath-devx atproto sync --dry-run
```

**Built pages instead of markdown:** set `html` (built directory, page globs, content selector) in `atproto.config.ts` and run the sync after the build. Each page's title, description, og:image and text become the document, and its link tag is written into the build. See [Publishing built pages](docs/atproto.md#publishing-built-pages-html-source).

**Consumer `package.json` script:**

```json
"sync:atproto": "snath-devx atproto sync",
"sync:atproto:dry-run": "snath-devx atproto sync --dry-run"
```

**Environment variables** (also loaded from `.env` via [dotenv](https://www.npmjs.com/package/dotenv)):

| Variable | Purpose |
|----------|---------|
| `ATPROTO_APP_PASSWORD` | App password from bsky.app/settings/app-passwords |
| `ATP_IDENTIFIER` | Handle or DID (e.g. `slacktivist.com`) |
| `BLUESKY_CROSSPOST` | Set to `0` to disable Bluesky announcement skeets |

**Verification in a post layout:**

```astro
---
import { generateDocumentLinkTag } from '@scottnath/devx/atproto';
const linkTag = entry.data.atprotoRkey && did
  ? generateDocumentLinkTag(did, entry.data.atprotoRkey)
  : null;
---
```

**Blog comments (v1):** `BlogComments.astro` lives in the site template; it imports `fetchComments` from `@scottnath/devx/atproto`. Sync writes `bskyPostUri` to frontmatter; rebuild to refresh threads.

**CI:** merge [atproto-publish.workflow.snippet.yml](docs/atproto-examples/atproto-publish.workflow.snippet.yml); secrets `ATPROTO_APP_PASSWORD`, `ATP_IDENTIFIER`.

## Node

Use Node 26 (`.nvmrc` contains `26`).

## Working on devx

Start with [AGENTS.md](AGENTS.md): a map of the repo, the commands, and the rules. Each directory has its own README.

```bash
npm ci
npm run verify       # rules, unit tests, typecheck, site build, Storybook build + pre-render check
npm run deps:check   # list available updates (npm-check-updates)
npm run deps:update  # upgrade, verify, and write the changelog-ready commit message
```

Dependency updates run daily in CI and follow [docs/dependency-updates.md](docs/dependency-updates.md). Chromatic runs on every push.
