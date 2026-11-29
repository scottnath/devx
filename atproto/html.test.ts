import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'node-html-parser';
import {
  elementText,
  injectDocumentLink,
  listHtmlFiles,
  localImagePath,
  pagePath,
  readHtmlPage,
  writeDocumentLink,
} from './html.js';
import { cleanup, makeTmpDir } from '../test/helpers/tmp.js';

const SITE = 'https://example.com';

const page = (head: string, body = '<main><h1>Ohio</h1><p>Legal.</p></main>') =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

const fullHead = [
  '<title>Ohio | Example</title>',
  '<meta property="og:title" content="How is Ohio?">',
  '<meta name="description" content="Ohio is 100% legal.">',
  '<meta property="og:image" content="https://example.com/cards/ohio.png">',
  '<meta property="article:published_time" content="2026-09-08T16:56:23.905Z">',
  '<meta property="article:modified_time" content="2026-10-01">',
  '<meta property="article:tag" content="cannabis">',
  '<meta property="article:tag" content="Ohio">',
].join('');

describe('pagePath', () => {
  it('maps index files to their folder and keeps other files', () => {
    assert.strictEqual(pagePath('index.html'), '/');
    assert.strictEqual(pagePath('locations/ohio/index.html'), '/locations/ohio/');
    assert.strictEqual(pagePath('about.html'), '/about.html');
  });
});

describe('elementText', () => {
  it('keeps block breaks, collapses spaces, drops scripts and styles', () => {
    const el = parse(
      '<main><h1>Title</h1><p>One   <b>two</b>\n three</p><script>x()</script><style>.a{}</style><ul><li>a</li><li>b</li></ul></main>',
    ).querySelector('main')!;
    assert.strictEqual(elementText(el), 'Title\nOne two three\na\nb');
  });

  it('reads role="img" as its label and drops hidden and excluded elements', () => {
    const el = parse(
      '<main><nav>Prev Next</nav><p>Score: <span role="img" aria-label="90% &amp; legal"><b>90</b></span></p><p aria-hidden="true">dup</p><p hidden>gone</p><div class="x">skip</div></main>',
    ).querySelector('main')!;
    assert.strictEqual(elementText(el, ['nav', '.x']), 'Score: 90% & legal');
  });
});

describe('localImagePath', () => {
  const exists = (p: string) => p.endsWith('/dist/cards/ohio.png');
  it('resolves same-site absolute and root-relative URLs into dir', () => {
    assert.strictEqual(localImagePath('https://example.com/cards/ohio.png', SITE, '/x/dist', exists), '/x/dist/cards/ohio.png');
    assert.strictEqual(localImagePath('/cards/ohio.png', SITE, '/x/dist', exists), '/x/dist/cards/ohio.png');
  });
  it('ignores other hosts and missing files; URL traversal stays inside dir', () => {
    assert.strictEqual(localImagePath('https://cdn.other.com/cards/ohio.png', SITE, '/x/dist', exists), undefined);
    assert.strictEqual(localImagePath('/cards/nope.png', SITE, '/x/dist', exists), undefined);
    assert.strictEqual(localImagePath('/../../etc/passwd', SITE, '/x/dist', () => true), '/x/dist/etc/passwd');
  });
});

describe('readHtmlPage', () => {
  const opts = { dir: '/x/dist', siteUrl: SITE, exists: () => true };

  it('reads every document field from the head and content element', () => {
    const read = readHtmlPage(page(fullHead), 'locations/ohio/index.html', opts);
    assert.ok('page' in read);
    assert.deepStrictEqual(
      { ...read.page, filePath: undefined },
      {
        file: 'locations/ohio/index.html',
        filePath: undefined,
        path: '/locations/ohio/',
        title: 'How is Ohio?',
        description: 'Ohio is 100% legal.',
        publishedAt: '2026-09-08T16:56:23.905Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
        tags: ['cannabis', 'Ohio'],
        textContent: 'Ohio\nLegal.',
        ogImage: 'https://example.com/cards/ohio.png',
        coverImagePath: '/x/dist/cards/ohio.png',
      },
    );
  });

  it('falls back to <title> and og:description', () => {
    const read = readHtmlPage(
      page(
        '<title>Plain</title><meta property="og:description" content="OG desc"><meta property="article:published_time" content="2026-01-01">',
      ),
      'a/index.html',
      opts,
    );
    assert.ok('page' in read);
    assert.strictEqual(read.page.title, 'Plain');
    assert.strictEqual(read.page.description, 'OG desc');
    assert.strictEqual(read.page.coverImagePath, undefined);
    assert.strictEqual(read.page.tags, undefined);
  });

  it('uses a custom content selector', () => {
    const read = readHtmlPage(page(fullHead, '<main>nav</main><article>Body</article>'), 'a.html', {
      ...opts,
      contentSelector: 'article',
    });
    assert.ok('page' in read);
    assert.strictEqual(read.page.textContent, 'Body');
  });

  it('skips pages with no publish date, title, or content element', () => {
    assert.deepStrictEqual(readHtmlPage(page('<title>T</title>'), 'a.html', opts), {
      skip: 'no valid article:published_time meta tag',
    });
    assert.deepStrictEqual(
      readHtmlPage(page('<meta property="article:published_time" content="2026-01-01">'), 'a.html', opts),
      { skip: 'no og:title or <title>' },
    );
    assert.deepStrictEqual(readHtmlPage(page(fullHead, '<div>x</div>'), 'a.html', opts), {
      skip: 'no element matches content selector "main"',
    });
  });
});

describe('injectDocumentLink', () => {
  const tag = '<link rel="site.standard.document" href="at://did:plc:x/site.standard.document/abc">';
  it('adds the tag before </head>', () => {
    assert.strictEqual(
      injectDocumentLink('<html><head><title>T</title></head><body></body></html>', tag),
      `<html><head><title>T</title>${tag}</head><body></body></html>`,
    );
  });
  it('replaces an existing tag instead of adding a second', () => {
    const once = injectDocumentLink('<head></head>', '<link rel="site.standard.document" href="old">');
    assert.strictEqual(injectDocumentLink(once, tag), `<head>${tag}</head>`);
  });
  it('leaves HTML without a head alone', () => {
    assert.strictEqual(injectDocumentLink('<p>x</p>', tag), '<p>x</p>');
  });
});

describe('files on disk', () => {
  let dir: string;
  beforeEach(() => {
    dir = makeTmpDir();
  });
  afterEach(() => cleanup(dir));

  it('lists included html files minus excludes, sorted', () => {
    for (const f of ['locations/b/index.html', 'locations/a/index.html', 'locations/us/a/index.html', 'locations/a/x.png']) {
      mkdirSync(join(dir, f, '..'), { recursive: true });
      writeFileSync(join(dir, f), '');
    }
    assert.deepStrictEqual(
      listHtmlFiles({ dir, include: ['locations/*/index.html'], exclude: ['locations/us/**'] }),
      ['locations/a/index.html', 'locations/b/index.html'],
    );
  });

  it('writeDocumentLink rewrites the built file', () => {
    const file = join(dir, 'index.html');
    writeFileSync(file, '<head></head>');
    writeDocumentLink(file, '<link rel="site.standard.document" href="at://x">');
    assert.strictEqual(readFileSync(file, 'utf8'), '<head><link rel="site.standard.document" href="at://x"></head>');
  });
});
