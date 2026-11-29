/**
 * Shared types for the devx atproto module — the single source of truth for
 * devx-specific shapes. Anything that already exists in `@atproto/api` (or
 * `@atproto/common-web`) is imported from there rather than redefined.
 */
import type { ComAtprotoRepoStrongRef } from '@atproto/api';

/**
 * An RGB color, accepted either as a `#rrggbb`/`#rgb` hex string or an explicit
 * `{ r, g, b }` object (each channel 0–255). Serialized to
 * `site.standard.theme.color#rgb`.
 */
export type RgbColorInput = string | { r: number; g: number; b: number };

/**
 * Basic publication theme colors, mapped to `site.standard.theme.basic`. Apps
 * use these to render your content in your palette.
 */
export interface AtprotoBasicTheme {
  /** Links and button backgrounds. */
  accent: RgbColorInput;
  /** Content background. */
  background: RgbColorInput;
  /** Content text. */
  foreground: RgbColorInput;
  /** Button text. */
  accentForeground: RgbColorInput;
}

/** Publication metadata for a `site.standard.publication` record. */
export interface AtprotoPublicationConfig {
  /** Human-readable name of the publication (≤500 graphemes). */
  name: string;
  /** Optional publication description (≤3000 graphemes). */
  description?: string;
  /**
   * Path (relative to cwd) to a square icon image — `image/*`, ≤1MB, ideally
   * ≥256×256. Uploaded as a blob and set as the publication `icon`.
   */
  iconPath?: string;
  /** Optional basic theme colors for `site.standard.theme.basic`. */
  theme?: AtprotoBasicTheme;
  /** Optional self-labels (content warnings) for the publication. */
  labels?: string[];
  /**
   * Whether the publication appears in discovery feeds. Omit to inherit the
   * lexicon default (`true`).
   */
  showInDiscover?: boolean;
}

/** Consumer-supplied configuration for {@link syncToAtproto} (Workflow A). */
export interface AtprotoSyncConfig {
  /** Canonical site URL, e.g. `https://slacktivist.com`. */
  siteUrl: string;
  /** ATProto handle or DID. Falls back to the `ATP_IDENTIFIER` env var. */
  identifier?: string;
  /**
   * Directory of blog markdown/mdx files (relative to cwd). Required unless
   * `html` is set; the two sources are mutually exclusive.
   */
  contentDir?: string;
  /** URL path prefix for posts, e.g. `/blog` → `/blog/my-post`. Markdown source only. */
  postPathPrefix?: string;
  /**
   * Publish built HTML pages instead of markdown files. Run the sync after the
   * site build: each page's title, description, og:image and text become the
   * document, and its `<link rel="site.standard.document">` tag is written into
   * the built file. See {@link AtprotoHtmlSource}.
   */
  html?: AtprotoHtmlSource;
  /** Publication record details. */
  publication: AtprotoPublicationConfig;
  /** Path to the sync state file (relative to cwd). */
  statePath?: string;
  /** Path to the syndication tracking file (relative to cwd). */
  syndicationPath?: string;
  /** Directory for `.well-known` static files (relative to cwd). */
  wellKnownDir?: string;
  /** Optional OG/thumbnail image for Bluesky crosspost embeds. */
  defaultOgPath?: string;
}

/**
 * Built-site source for the sync (`config.html`). Each matching page becomes
 * one `site.standard.document`, read from its `<head>` metadata:
 *
 * | Record field | Read from |
 * |--------------|-----------|
 * | `title` | `og:title`, else `<title>` |
 * | `description` | `<meta name="description">`, else `og:description` |
 * | `coverImage` | `og:image` — a same-site URL resolved to the file in `dir` and uploaded |
 * | `publishedAt` | `article:published_time` (required; pages without it are skipped) |
 * | `updatedAt` | `article:modified_time` |
 * | `tags` | every `article:tag` |
 * | `path` | the page's URL path (`locations/ohio/index.html` → `/locations/ohio/`) |
 * | `textContent` | text of `contentSelector`, minus `contentExclude` and hidden elements; `role="img"` reads as its `aria-label` |
 *
 * Records are matched to pages by `path`, so no state file is kept. A record is
 * written only when one of those fields changed; an unchanged cover image (same
 * bytes, by CID) is not re-uploaded.
 */
export interface AtprotoHtmlSource {
  /** Built site directory (relative to cwd), e.g. `dist`. */
  dir: string;
  /** Pages to publish: globs relative to `dir`, e.g. `['blog/*\/index.html']`. */
  include: string[];
  /** Globs (relative to `dir`) to leave out, e.g. duplicate alias pages. */
  exclude?: string[];
  /** CSS selector of the element whose text becomes `textContent`. Default `main`. */
  contentSelector?: string;
  /**
   * CSS selectors inside the content element to leave out of `textContent`,
   * e.g. page navigation or a visual summary repeated further down.
   */
  contentExclude?: string[];
}

/** Parsed CLI flags controlling a sync run. */
export interface SyncArgs {
  /** Preview changes without writing to the PDS or disk. */
  dryRun: boolean;
  /** Re-publish every post regardless of content hash. */
  force: boolean;
  /** Limit the run to a single post slug. */
  postSlug?: string;
  /** Delete remote documents that no longer exist locally. */
  delete: boolean;
}

/** Outcome of syncing a single post. */
export interface SyncResult {
  /** Post slug (or remote path for deletions). */
  slug: string;
  /** What happened to this post during the run. */
  action: 'created' | 'updated' | 'skipped' | 'deleted' | 'unchanged' | 'error';
  /** AT-URI of the resulting document, when known. */
  uri?: string;
  /** Error message when `action` is `'error'`. */
  error?: string;
}

/** Persisted sync state, keyed by post path, used for idempotent runs. */
export interface AtprotoState {
  /** DID of the authenticated repo. */
  did: string;
  /** AT-URI of the site's `site.standard.publication` record. */
  publicationAtUri: string;
  /** Map of post path → content hash of the last published version. */
  contentHashes: Record<string, string>;
  /** Map of post path → document rkey on the PDS. */
  documentRkeys: Record<string, string>;
}

/**
 * A syndicated Bluesky announcement: a strong ref to the skeet plus when it
 * was created. Augments `com.atproto.repo.strongRef` rather than redefining it.
 */
export interface SyndicationEntry extends ComAtprotoRepoStrongRef.Main {
  /** ISO timestamp of when the announcement skeet was created. */
  syndicatedAt: string;
}

/** Local record of which posts have been announced on Bluesky, keyed by post path. */
export interface AtprotoSyndication {
  /** Map of post path → syndication entry. */
  posts: Record<string, SyndicationEntry>;
}

/** Frontmatter fields read from a blog markdown/mdx file. */
export interface BlogPostFrontmatter {
  /** Post title. */
  title: string;
  /** Optional short description / summary. */
  description?: string;
  /** Publish date. */
  date: Date;
  /** Optional tags. */
  tags?: string[];
  /** When `true`, the post is skipped during sync. */
  draft?: boolean;
  /** Set to `false` to opt out of the Bluesky announcement. */
  crosspost?: boolean;
  /** Local path to an OG/thumbnail image for the Bluesky embed (e.g. `public/images/post.png`). */
  ogImage?: string;
  /** AT-URI of the published `site.standard.document` (written back by sync). */
  atprotoUri?: string;
  /** Document rkey on the PDS (written back by sync). */
  atprotoRkey?: string;
  /** AT-URI of the Bluesky announcement skeet (written back by sync). */
  bskyPostUri?: string;
}

/** A blog post loaded from disk, ready to publish. */
export interface BlogPost {
  /** Path-based slug relative to the content dir (e.g. `nested/post`). */
  slug: string;
  /** Absolute path to the source file. */
  filePath: string;
  /** Site-relative URL path, e.g. `/blog/nested/post`. */
  postPath: string;
  /** Parsed frontmatter. */
  frontmatter: BlogPostFrontmatter;
  /** Raw markdown body (frontmatter stripped). */
  body: string;
  /** SHA-256 hash of the full source file, used to detect changes. */
  contentHash: string;
  /** Markdown with root-relative links resolved to absolute URLs. */
  markdown: string;
  /** Plain-text rendering of the markdown for `textContent`. */
  textContent: string;
}

/** Input for creating/ensuring a `site.standard.publication` record. */
export interface PublicationInput {
  /** Canonical site URL. */
  url: string;
  /** Publication name. */
  name: string;
  /** Optional description. */
  description?: string;
  /** Path (relative to cwd) to a square icon image to upload as a blob. */
  iconPath?: string;
  /** Optional basic theme colors. */
  theme?: AtprotoBasicTheme;
  /** Optional self-labels (content warnings). */
  labels?: string[];
  /** Whether the publication appears in discovery feeds. */
  showInDiscover?: boolean;
}

/** A publication record summary returned when listing publications. */
export interface PublicationSummary {
  /** AT-URI of the publication record. */
  uri: string;
  /** Record key parsed from the AT-URI. */
  rkey: string;
  /** Canonical site URL stored on the record. */
  url: string;
  /** The full stored record value (used to decide whether an update is needed). */
  value: Record<string, unknown>;
}

/** Input for creating/updating a `site.standard.document` record. */
export interface DocumentInput {
  /** AT-URI of the parent publication. */
  site: string;
  /** Document title. */
  title: string;
  /** Site-relative URL path. */
  path: string;
  /** ISO publish timestamp. */
  publishedAt: string;
  /** Optional description. */
  description?: string;
  /** Optional tags. */
  tags?: string[];
  /** Plain-text body. */
  textContent: string;
  /** Markdown body, written as `site.standard.content.markdown`. Omitted when absent. */
  markdown?: string;
  /** Uploaded cover image blob ref (`coverImage`). */
  coverImage?: BlobRef;
  /** ISO timestamp of the last change. Defaults to now on update. */
  updatedAt?: string;
  /** Optional strong ref to the Bluesky announcement skeet. */
  bskyPostRef?: ComAtprotoRepoStrongRef.Main;
}

/** A blob reference as returned by `com.atproto.repo.uploadBlob` (JSON form). */
export interface BlobRef {
  $type: 'blob';
  ref: { $link: string };
  mimeType: string;
  size: number;
}

/** A `site.standard.document` record as stored on the PDS. */
export interface StoredDocument {
  /** AT-URI of the document record. */
  uri: string;
  /** Document rkey. */
  rkey: string;
  /** Site-relative URL path, if present on the record. */
  path?: string;
  /** Strong ref to the Bluesky announcement skeet, if present. */
  bskyPostRef?: ComAtprotoRepoStrongRef.Main;
  /** The full stored record value (used to decide whether an update is needed). */
  value: Record<string, unknown>;
}

/** Result of creating a document: its AT-URI and parsed rkey. */
export interface CreatedDocument {
  /** AT-URI of the new document. */
  uri: string;
  /** Parsed rkey of the new document. */
  rkey: string;
}

/** Input for {@link createBlueskyTeaser}. */
export interface CrosspostInput {
  /** Skeet text (the announcement copy). */
  text: string;
  /** Canonical URL of the article being announced. */
  url: string;
  /** Article title, used for the external embed card. */
  title: string;
  /** Short summary for the external embed card (required by Bluesky). */
  description: string;
  /** Optional path to a local thumbnail image for the embed. */
  thumbPath?: string;
}

/** Strong ref to a created Bluesky skeet (its AT-URI and CID). */
export type CrosspostResult = ComAtprotoRepoStrongRef.Main;

/** Shared actor shape for likes, reposts, comments, quotes. */
export interface BlueskyActor {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  /** Public profile URL on bsky.app. */
  profileUrl: string;
}

export interface PostLike {
  actor: BlueskyActor;
  likedAt: Date;
}

export interface PostRepost {
  actor: BlueskyActor;
  /** When the repost happened; the public API does not expose this per actor. */
  repostedAt: Date;
}

export interface PostQuote {
  uri: string;
  text: string;
  author: BlueskyActor;
  quotedAt: Date;
  sourceUrl: string;
}

export interface PostEngagement {
  likeCount?: number;
  repostCount?: number;
  quoteCount?: number;
  replyCount?: number;
  bookmarkCount?: number;
}

export interface FetchReactionsOptions {
  /** Page size. Default `50`. */
  limit?: number;
  cursor?: string;
}

/** A federated comment derived from a Bluesky post. */
export interface Comment {
  /** AT-URI of the source post. */
  uri: string;
  /** CID of the source post. */
  cid: string;
  /** Post text. */
  text: string;
  /** Author profile. */
  author: BlueskyActor;
  /** When the post was created. */
  createdAt: Date;
  /** Origin network. */
  source: 'bluesky';
  /** Public URL to the post on bsky.app. */
  sourceUrl: string;
  /** AT-URI of the parent post, when this is a reply. */
  parentUri?: string;
  /** Like count, if available. */
  likeCount?: number;
  /** Reply count, if available. */
  replyCount?: number;
  /** Repost count, if available. */
  repostCount?: number;
  /** Quote count, if available. */
  quoteCount?: number;
  /** Bookmark count, if available. */
  bookmarkCount?: number;
  /** Nested replies (populated by {@link buildCommentTree}). */
  replies?: Comment[];
}

/** Options for {@link fetchComments}. */
export interface FetchCommentsOptions {
  /** AT-URI of the announcement skeet whose replies become comments. */
  bskyPostUri?: string;
  /** Canonical article URL (reserved; mention search is not available on the public API). */
  canonicalUrl?: string;
  /** Maximum reply depth to traverse. Default `3`. */
  maxDepth?: number;
  /** Maximum number of comments to return. Default `100`. */
  maxComments?: number;
}
