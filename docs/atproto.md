# AT Protocol for devx Astro sites

Connect an **Astro** static site (GitHub Pages, [devx-template](https://github.com/scottnath/devx-template) shape) to the [ATmosphere](https://atproto.com/): publish long-form posts as [standard.site](https://standard.site/) documents, optionally announce them on Bluesky, and show federated comment threads on your blog pages.

Implementation lives in `@scottnath/devx` — CLI plus a small library on `@atproto/api`. Site-specific layout and content schema live in the template repo.

For research, tooling comparisons, and why we built it this way, see [history/atproto.md](history/atproto.md).

---

## Glossary

| Term | Meaning |
|------|---------|
| **Handle** | Public name (e.g. `slacktivist.com`) — verified via DNS |
| **DID** | Permanent identity (e.g. `did:plc:…`) |
| **PDS** | Where your records live (for many Bluesky users: Bluesky-hosted, not your web server) |
| **standard.site** | Lexicons for long-form: `site.standard.publication`, `site.standard.document` |
| **Your Astro site** | Static HTML on GitHub Pages — separate from the PDS |

Publishing to the atmosphere means writing **records on your PDS**. The website and the PDS are linked by verification (`.well-known`, `<link>` tags), not by being the same server.

---

## Overview

```mermaid
flowchart LR
  blog["Blog markdown\nin repo"]
  sync["snath-devx\natproto sync"]
  pds["PDS records\nsite.standard.document"]
  bsky["Bluesky skeet\n(announcement)"]
  site["Static site\nastro build"]
  comments["BlogComments\nat build time"]

  blog --> sync --> pds
  sync --> bsky
  sync --> blog
  blog --> site
  bsky --> comments
  site --> comments
```

**Source of truth for articles:** markdown in `src/content/blog/`.

1. Write posts locally (skip `draft: true` when ready to publish).
2. Run **`snath-devx atproto sync`** (locally or in CI) — creates/updates PDS documents, optionally posts a Bluesky announcement, writes sync state and frontmatter.
3. **`astro build`** — static site with verification tags and federated comments on posts that have a `bskyPostUri`.

---

## What devx ships

| Artifact | Purpose |
|----------|---------|
| `snath-devx atproto sync` | CLI — publish markdown posts or built pages; dry-run, force, single-post, delete |
| `@scottnath/devx/atproto` | `fetchComments`, `countComments`, `fetchLikes`, `fetchRepostedBy`, `fetchQuotes`, `fetchPostEngagement`, `generateDocumentLinkTag`, types |
| `@scottnath/devx/atproto/components/*` | Shared Astro components: `BlogPost`, `BlogComments`, `BlueskyLikes`, `BlueskyReposts`, `BlueskyQuotes`, `BlueskyUser` |

**Dependency:** `@atproto/api` only (via devx). No third-party Astro ATProto packages.

**State files (markdown source):** `atproto-state.json`, `atproto-syndication.json` (gitignored locally; CI may commit them). The html source keeps none. Sync writes `atprotoUri`, `atprotoRkey`, and `bskyPostUri` to post frontmatter.

---

## Setup checklist

1. [ ] `public/.well-known/atproto-did` — plain DID line for domain identity
2. [ ] `atproto.config.ts` — copy from [atproto.config.example.ts](atproto-examples/atproto.config.example.ts)
3. [ ] Blog collection — see [content.config.example.ts](atproto-examples/content.config.example.ts)
4. [ ] Thin `BlogPost.astro` wrapper around `@scottnath/devx/atproto/components/BlogPost.astro` — see [Site integration](#site-integration)
5. [ ] Credentials — `ATPROTO_APP_PASSWORD`, `ATP_IDENTIFIER` (env or `.env`)
6. [ ] GitHub Actions secrets for CI sync — see [atproto-publish.workflow.snippet.yml](atproto-examples/atproto-publish.workflow.snippet.yml)
7. [ ] GitHub Pages: `include-hidden-files: 'true'` on `upload-pages-artifact` so `.well-known` deploys
8. [ ] Verify: [pdsls.dev](https://pdsls.dev/) for records; resolve handle via public API

Check handle: `curl 'https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=YOUR_HANDLE'`

---

## Configuration

### `atproto.config.ts`

Copy [atproto.config.example.ts](atproto-examples/atproto.config.example.ts). Key fields:

| Field | Purpose |
|-------|---------|
| `siteUrl` | Canonical site URL (used in published markdown links) |
| `identifier` | Handle or DID; falls back to `ATP_IDENTIFIER` env |
| `contentDir` | Blog markdown directory |
| `postPathPrefix` | URL prefix, e.g. `/blog` |
| `publication` | Metadata for `site.standard.publication` (see below) |

On first sync, devx ensures the publication record exists and writes `public/.well-known/site.standard.publication`. On later syncs it updates the record in place whenever the metadata below changes.

#### `publication` fields

Maps to the [`site.standard.publication`](https://standard.site/) lexicon:

| Field | Type | Purpose |
|-------|------|---------|
| `name` | string | Publication name (≤500 graphemes) — **required** |
| `description` | string | Brief description (≤3000 graphemes) |
| `iconPath` | string | Path (relative to cwd) to a square icon — `image/*`, ≤1MB, ideally ≥256×256. Uploaded as a blob; shown in Bluesky's enhanced [Standard.site preview](https://atproto.com/blog/standard-site-bluesky-timeline) |
| `theme` | object | `accent`, `background`, `foreground`, `accentForeground` colors (hex string or `{ r, g, b }`), written as `site.standard.theme.basic` |
| `labels` | string[] | Self-labels / content warnings (`com.atproto.label.defs#selfLabels`) |
| `showInDiscover` | boolean | Appear in discovery feeds; omit to inherit the lexicon default (`true`) |

The `url` on the record is derived from `siteUrl` — you don't set it in `publication`.

**Icon updates:** the icon blob is uploaded once (when the record has none yet). Run `sync --force` to replace an existing icon.

### Environment variables

Loaded from the process environment and from `.env` in the project root ([dotenv](https://www.npmjs.com/package/dotenv)).

| Variable | Purpose |
|----------|---------|
| `ATPROTO_APP_PASSWORD` | [App password](https://bsky.app/settings/app-passwords) for sync |
| `ATP_IDENTIFIER` | Handle or DID (e.g. `slacktivist.com`) |
| `BLUESKY_CROSSPOST` | Set to `0` to disable Bluesky announcement skeets |

### Blog frontmatter

After sync, these fields may be written automatically:

| Field | Purpose |
|-------|---------|
| `atprotoUri` | AT-URI of the `site.standard.document` |
| `atprotoRkey` | Document record key (stable verification) |
| `bskyPostUri` | Announcement skeet URI (for federated comments) |
| `crosspost: false` | Opt out of Bluesky announcement for one post |
| `ogImage` | Local path for embed thumbnail (e.g. `public/images/post.png`); falls back to `defaultOgPath` in config |
| `draft: true` | Skipped by sync |

---

## Site integration

### Content collection

```ts
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    draft: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
    atprotoUri: z.string().optional(),
    atprotoRkey: z.string().optional(),
    bskyPostUri: z.string().optional(),
    crosspost: z.boolean().optional(),
  }),
});
```

### Post layout — article + verification

Import shared components from devx and wrap with your site `Layout`:

```astro
---
import DevxBlogPost from '@scottnath/devx/atproto/components/BlogPost.astro';
import Layout from './Layout.astro';
import { generateDocumentLinkTag } from '@scottnath/devx/atproto';

const documentLinkTag =
  entry.data.atprotoRkey && did
    ? generateDocumentLinkTag(did, entry.data.atprotoRkey)
    : null;
---
<Layout title={entry.data.title} description={entry.data.description}>
  <Fragment slot="head">
    {documentLinkTag && <Fragment set:html={documentLinkTag} />}
  </Fragment>
  <DevxBlogPost
    title={entry.data.title}
    description={entry.data.description}
    date={entry.data.date}
    bskyPostUri={entry.data.bskyPostUri}
    canonicalUrl={canonicalUrl}
    ogImage={entry.data.ogImage}
  >
    <slot />
  </DevxBlogPost>
</Layout>
```

`DevxBlogPost` renders the article header/body plus federated **likes**, **reposts**, **quotes**, and **comments** at build time (static HTML). Rebuild after new Bluesky activity.

Individual engagement components are also available:

```astro
import BlogComments from '@scottnath/devx/atproto/components/BlogComments.astro';
import BlueskyLikes from '@scottnath/devx/atproto/components/BlueskyLikes.astro';
```

### Document verification tag

---

## Publishing built pages (html source)

For pages that are not markdown posts (pages built from data, docs, landing pages), set `html` in `atproto.config.ts` instead of `contentDir` and run the sync **after the site build, before deploy**. The built page is the document: its metadata and text go into the record, and the sync writes the page's `<link rel="site.standard.document">` tag into the built file. Example: [atproto.config.html.example.ts](atproto-examples/atproto.config.html.example.ts).

```ts
html: {
  dir: 'dist',
  include: ['guides/*/index.html'],  // globs relative to dir
  exclude: ['guides/legacy/**'],     // optional
  contentSelector: 'main',           // optional, default 'main'
  contentExclude: ['nav'],           // optional: selectors left out of textContent
},
```

Each page needs these in its `<head>`:

| Record field | Read from | |
|--------------|-----------|---|
| `title` | `og:title`, else `<title>` | required |
| `publishedAt` | `<meta property="article:published_time">` | required; pages without it are skipped |
| `description` | `<meta name="description">`, else `og:description` | |
| `coverImage` | `og:image` — a URL on `siteUrl` (or root-relative) whose file exists in `dir`; png, jpeg, webp, gif or avif, ≤1 MB | |
| `updatedAt` | `<meta property="article:modified_time">` | |
| `tags` | every `<meta property="article:tag">` | |
| `path` | the file's URL path: `guides/setup/index.html` → `/guides/setup/` | |
| `textContent` | text of `contentSelector`: scripts, styles, `hidden`/`aria-hidden` elements and `contentExclude` removed; `role="img"` elements read as their `aria-label` | |

The record has no `content` body: the page itself is the content.

**No state files.** Documents are matched to pages by `path` within your publication, and a record is written only when a field changed. Cover images are compared by CID with the stored blob, so an unchanged image is not uploaded again. `.well-known/site.standard.publication` is written into `dir` (override with `wellKnownDir`). Nothing needs committing back to the repo.

**Not in this mode:** Bluesky announcements, frontmatter write-back, and the comment/engagement components (they need an announcement post).

**CI:** add the sync between build and deploy — [atproto-publish-html.workflow.snippet.yml](atproto-examples/atproto-publish-html.workflow.snippet.yml).

---

## CLI

```bash
# Publish (or update) all non-draft posts
npx snath-devx atproto sync

# Preview without writing
npx snath-devx atproto sync --dry-run

# Re-publish everything
npx snath-devx atproto sync --force

# Single post
npx snath-devx atproto sync --post my-slug

# Custom config path
npx snath-devx atproto sync -c atproto.config.ts
```

**Consumer `package.json`:**

```json
"sync:atproto": "snath-devx atproto sync",
"sync:atproto:dry-run": "snath-devx atproto sync --dry-run"
```

In the devx repo itself (cannot invoke its own bin symlink during development):

```json
"sync:atproto": "node --import tsx cli/index.ts atproto sync"
```

---

## CI/CD

Merge [atproto-publish.workflow.snippet.yml](atproto-examples/atproto-publish.workflow.snippet.yml) into your Publish workflow.

Typical order: **sync → commit state/frontmatter → build → deploy**.

Secrets: `ATPROTO_APP_PASSWORD`, `ATP_IDENTIFIER`. Optional variable: `BLUESKY_CROSSPOST`.

Commit bot should use `[skip ci]` on state commits. Node `>=26`.

---

## Images

| Image type | Where it lives | Bluesky embed |
|------------|----------------|---------------|
| Inline in blog markdown | `public/images/` on site | — |
| Per-post embed thumb | Frontmatter `ogImage` (e.g. `public/images/post.png`) | Uploaded on announcement |
| Site default embed thumb | `defaultOgPath` in `atproto.config.ts` | Used when post has no `ogImage` |

Prefer stable `public/images/…` paths over hashed `/_astro/…` URLs in markdown sent to the PDS.

---

## Links

- [standard.site](https://standard.site/)
- [ATProto docs](https://atproto.com/)
- [Astro v6 upgrade guide](https://docs.astro.build/en/guides/upgrade-to/v6/)
- [Design history & tooling survey](history/atproto.md)
