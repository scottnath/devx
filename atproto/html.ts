import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { parse, type HTMLElement } from 'node-html-parser';
import type { AtprotoHtmlSource } from './types.js';

/** One built page, read for publishing as a `site.standard.document`. */
export interface HtmlPage {
  /** Path of the file relative to the source `dir`, e.g. `locations/ohio/index.html`. */
  file: string;
  /** Absolute path of the file. */
  filePath: string;
  /** Site-relative URL path, e.g. `/locations/ohio/`. */
  path: string;
  title: string;
  description?: string;
  /** ISO timestamp from `article:published_time`. */
  publishedAt: string;
  /** ISO timestamp from `article:modified_time`. */
  updatedAt?: string;
  tags?: string[];
  /** Plain text of the content element. */
  textContent: string;
  /** Local file behind `og:image`, when it is a same-site URL that exists in `dir`. */
  coverImagePath?: string;
  /** The raw `og:image` value, for messages. */
  ogImage?: string;
}

/** Elements whose text is never content: code, and anything hidden from assistive tech. */
const NON_CONTENT = 'script, style, noscript, template, [hidden], [aria-hidden="true"]';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Site-relative URL path for a built file: `a/b/index.html` → `/a/b/`, `a/b.html` → `/a/b.html`. */
export function pagePath(file: string): string {
  const posix = file.replace(/\\/g, '/');
  if (posix === 'index.html') return '/';
  if (posix.endsWith('/index.html')) return `/${posix.slice(0, -'index.html'.length)}`;
  return `/${posix}`;
}

/**
 * Text of an element as a reader hears it, block by block, with whitespace
 * collapsed inside each line: scripts, styles and hidden elements are dropped,
 * `role="img"` elements read as their `aria-label`, and anything matching
 * `exclude` (CSS selectors) is left out.
 */
export function elementText(el: HTMLElement, exclude: string[] = []): string {
  const copy = parse(el.outerHTML);
  for (const node of copy.querySelectorAll([NON_CONTENT, ...exclude].join(', '))) node.remove();
  for (const node of copy.querySelectorAll('[role="img"][aria-label]')) {
    node.replaceWith(` ${escapeHtml(node.getAttribute('aria-label')!)} `);
  }
  return copy.structuredText
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Normalize a date string to an ISO timestamp, or `undefined` when it does not parse. */
function isoDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/**
 * Resolve an `og:image` URL to a file in the built site, when it points at this
 * site (`siteUrl`) or is root-relative. Returns `undefined` for other hosts or
 * missing files.
 */
export function localImagePath(
  ogImage: string,
  siteUrl: string,
  dir: string,
  exists: (path: string) => boolean,
): string | undefined {
  let pathname: string;
  try {
    const url = new URL(ogImage, `${siteUrl.replace(/\/$/, '')}/`);
    if (url.origin !== new URL(siteUrl).origin) return undefined;
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return undefined;
  }
  const file = join(dir, pathname);
  if (!file.startsWith(resolve(dir))) return undefined;
  return exists(file) ? file : undefined;
}

/**
 * Read one built page. Returns `undefined` (with a reason) when it cannot be
 * published: no title, no `article:published_time`, or no content element.
 */
export function readHtmlPage(
  html: string,
  file: string,
  options: {
    dir: string;
    siteUrl: string;
    contentSelector?: string;
    contentExclude?: string[];
    exists: (path: string) => boolean;
  },
): { page: HtmlPage } | { skip: string } {
  const root = parse(html);
  const meta = (attr: 'name' | 'property', key: string) =>
    root.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content')?.trim() || undefined;

  const title = meta('property', 'og:title') ?? root.querySelector('title')?.text.trim();
  if (!title) return { skip: 'no og:title or <title>' };

  const publishedAt = isoDate(meta('property', 'article:published_time'));
  if (!publishedAt) return { skip: 'no valid article:published_time meta tag' };

  const selector = options.contentSelector ?? 'main';
  const content = root.querySelector(selector);
  if (!content) return { skip: `no element matches content selector "${selector}"` };

  const tags = root
    .querySelectorAll('meta[property="article:tag"]')
    .map((m) => m.getAttribute('content')?.trim())
    .filter((t): t is string => !!t);

  const ogImage = meta('property', 'og:image');
  const dir = resolve(options.dir);

  return {
    page: {
      file,
      filePath: join(dir, file),
      path: pagePath(file),
      title,
      description: meta('name', 'description') ?? meta('property', 'og:description'),
      publishedAt,
      updatedAt: isoDate(meta('property', 'article:modified_time')),
      tags: tags.length > 0 ? tags : undefined,
      textContent: elementText(content, options.contentExclude),
      ogImage,
      coverImagePath: ogImage
        ? localImagePath(ogImage, options.siteUrl, dir, options.exists)
        : undefined,
    },
  };
}

/** List the files a source selects, relative to its `dir`, sorted. */
export function listHtmlFiles(source: AtprotoHtmlSource): string[] {
  const cwd = resolve(source.dir);
  const files = globSync(source.include, { cwd, exclude: source.exclude ?? [] });
  return [...new Set(files.map((f) => f.replace(/\\/g, '/')))]
    .filter((f) => extname(f) === '.html')
    .sort();
}

const LINK_TAG = /<link\b[^>]*\brel=["']?site\.standard\.document["']?[^>]*>\s*/gi;

/**
 * Put `tag` (a `<link rel="site.standard.document">`) into the page's `<head>`,
 * replacing any existing one. Returns the HTML unchanged when there is no
 * `</head>`.
 */
export function injectDocumentLink(html: string, tag: string): string {
  const without = html.replace(LINK_TAG, '');
  const at = without.search(/<\/head>/i);
  if (at === -1) return html;
  return `${without.slice(0, at)}${tag}${without.slice(at)}`;
}

/** Rewrite a built file with its document link tag. */
export function writeDocumentLink(filePath: string, tag: string): void {
  const html = readFileSync(filePath, 'utf8');
  const next = injectDocumentLink(html, tag);
  if (next !== html) writeFileSync(filePath, next);
}
