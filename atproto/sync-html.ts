import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import type { AtprotoClient } from './client.js';
import { documentRecord, toBlobJson } from './client.js';
import { resolveThumbPath } from './crosspost.js';
import { blobCid } from './cid.js';
import { listHtmlFiles, readHtmlPage, writeDocumentLink, type HtmlPage } from './html.js';
import { stableStringify } from './publication.js';
import { openSession } from './session.js';
import type {
  AtprotoHtmlSource,
  AtprotoSyncConfig,
  BlobRef,
  DocumentInput,
  StoredDocument,
  SyncArgs,
  SyncResult,
} from './types.js';
import { generateDocumentLinkTag, writePublicationWellKnown } from './verification.js';

/** `coverImage` accepts images up to 1 MB. */
export const MAX_COVER_BYTES = 1_000_000;

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Load every page the source selects; pages that cannot be published come back as skips. */
export function loadHtmlPages(
  source: AtprotoHtmlSource,
  siteUrl: string,
): { pages: HtmlPage[]; skipped: { file: string; reason: string }[] } {
  const dir = resolve(source.dir);
  if (!existsSync(dir)) throw new Error(`Built site not found: ${source.dir} (run the build first)`);
  const pages: HtmlPage[] = [];
  const skipped: { file: string; reason: string }[] = [];
  for (const file of listHtmlFiles(source)) {
    const html = readFileSync(join(dir, file), 'utf8');
    const read = readHtmlPage(html, file, {
      dir,
      siteUrl,
      contentSelector: source.contentSelector,
      contentExclude: source.contentExclude,
      exists: (p) => existsSync(p) && statSync(p).isFile(),
    });
    if ('skip' in read) skipped.push({ file, reason: read.skip });
    else pages.push(read.page);
  }
  return { pages, skipped };
}

/**
 * The cover image blob for a page: the stored one when the local file has the
 * same CID, otherwise a fresh upload. `undefined` when the page has no usable
 * local image.
 */
async function coverFor(
  client: AtprotoClient,
  page: HtmlPage,
  existing: StoredDocument | undefined,
  force: boolean,
): Promise<{ blob?: BlobRef; uploaded: boolean }> {
  if (!page.coverImagePath) return { uploaded: false };
  const mimeType = MIME[extname(page.coverImagePath).toLowerCase()];
  if (!mimeType) {
    console.warn(`  ${page.path}: og:image ${page.ogImage} is not png/jpeg/webp/gif/avif; no cover image`);
    return { uploaded: false };
  }
  const bytes = readFileSync(page.coverImagePath);
  if (bytes.byteLength > MAX_COVER_BYTES) {
    console.warn(`  ${page.path}: og:image is ${bytes.byteLength} bytes (max ${MAX_COVER_BYTES}); no cover image`);
    return { uploaded: false };
  }
  const stored = existing?.value.coverImage;
  if (!force && stored) {
    const json = toBlobJson(stored);
    if (json.ref.$link === blobCid(bytes) && json.mimeType === mimeType) {
      return { blob: json, uploaded: false };
    }
  }
  return { blob: await client.uploadBlob(bytes, mimeType), uploaded: true };
}

/** The record fields compared to decide whether a stored document is current. */
function comparable(record: Record<string, unknown>, withUpdatedAt: boolean): string {
  const { updatedAt, $type: _type, coverImage, ...rest } = record;
  const cover = coverImage ? toBlobJson(coverImage) : undefined;
  return stableStringify({ ...rest, coverImage: cover, updatedAt: withUpdatedAt ? updatedAt : undefined });
}

/**
 * Publish built HTML pages as `site.standard.document` records, then write each
 * page's `<link rel="site.standard.document">` tag into the built file. Run it
 * after the site build and before deploy.
 *
 * Stateless: records are matched to pages by `path` within this publication,
 * and only written when their fields change. Bluesky announcements are not
 * made from this source.
 */
export async function syncHtmlToAtproto(
  config: AtprotoSyncConfig,
  source: AtprotoHtmlSource,
  args: SyncArgs,
): Promise<SyncResult[]> {
  const cwd = process.cwd();
  const siteUrl = config.siteUrl.replace(/\/$/, '');
  const wellKnownDir = resolve(cwd, config.wellKnownDir ?? join(source.dir, '.well-known'));

  const { pages: allPages, skipped } = loadHtmlPages(source, siteUrl);
  console.log(`Found ${allPages.length + skipped.length} pages in ${source.dir}`);

  const results: SyncResult[] = [];
  for (const s of skipped) {
    console.warn(`  skip ${s.file}: ${s.reason}`);
    results.push({ slug: s.file, action: 'skipped', error: s.reason });
  }

  let pages = allPages;
  if (args.postSlug) {
    const want = args.postSlug.replace(/^\/|\/$/g, '');
    pages = pages.filter((p) => p.path.replace(/^\/|\/$/g, '') === want || p.file === args.postSlug);
    if (pages.length === 0) throw new Error(`Page not found: ${args.postSlug}`);
  }

  const client = await openSession(config, args);

  if (!client) {
    for (const page of pages) {
      const cover = page.coverImagePath
        ? relative(cwd, page.coverImagePath)
        : page.ogImage
          ? `none (${page.ogImage} is not a file in ${source.dir})`
          : 'none';
      console.log(`  would publish ${page.path} — "${page.title}"`);
      console.log(`    cover image: ${cover}; text: ${page.textContent.length} chars`);
      results.push({ slug: page.path, action: 'created' });
    }
    console.log(`Would ensure publication for ${siteUrl}`);
    console.log(`Would write ${wellKnownDir}/site.standard.publication and link tags into ${pages.length} pages`);
    return results;
  }

  const publicationAtUri = await client.ensurePublication(
    {
      url: siteUrl,
      name: config.publication.name,
      description: config.publication.description,
      iconPath: resolveThumbPath(cwd, config.publication.iconPath),
      theme: config.publication.theme,
      labels: config.publication.labels,
      showInDiscover: config.publication.showInDiscover,
    },
    { force: args.force },
  );
  console.log(`Publication: ${publicationAtUri}`);
  writePublicationWellKnown(wellKnownDir, publicationAtUri);

  const existingDocs = (await client.listDocuments()).filter(
    (d) => d.value.site === publicationAtUri,
  );
  const existingByPath = new Map(existingDocs.map((d) => [d.path, d]));

  for (const page of pages) {
    try {
      const existing = existingByPath.get(page.path);
      const cover = await coverFor(client, page, existing, args.force);
      const input: DocumentInput = {
        site: publicationAtUri,
        title: page.title,
        path: page.path,
        publishedAt: page.publishedAt,
        description: page.description,
        tags: page.tags,
        textContent: page.textContent,
        coverImage: cover.blob,
        updatedAt: page.updatedAt,
      };

      let rkey: string;
      let uri: string;
      if (!existing) {
        const created = await client.createDocument(input);
        ({ rkey, uri } = created);
        console.log(`  create ${page.path}`);
        results.push({ slug: page.path, action: 'created', uri });
      } else if (
        args.force ||
        cover.uploaded ||
        comparable(documentRecord(input), page.updatedAt !== undefined) !==
          comparable(existing.value, page.updatedAt !== undefined)
      ) {
        rkey = existing.rkey;
        uri = await client.putDocument(rkey, input);
        console.log(`  update ${page.path}`);
        results.push({ slug: page.path, action: 'updated', uri });
      } else {
        ({ rkey, uri } = existing);
        results.push({ slug: page.path, action: 'unchanged', uri });
      }

      writeDocumentLink(page.filePath, generateDocumentLinkTag(client.did, rkey));
      if (results.at(-1)?.action !== 'unchanged') await sleep(100);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`  error ${page.path}: ${message}`);
      results.push({ slug: page.path, action: 'error', error: message });
    }
  }

  if (args.delete && !args.postSlug) {
    const local = new Set(allPages.map((p) => p.path));
    for (const doc of existingDocs) {
      if (doc.path && !local.has(doc.path)) {
        console.log(`  delete ${doc.path}`);
        await client.deleteDocument(doc.rkey);
        results.push({ slug: doc.path, action: 'deleted' });
      }
    }
  }

  return results;
}
