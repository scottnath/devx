import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { blobCid } from './cid.js';
import { documentRecord } from './client.js';
import { syncToAtproto } from './sync.js';
import type { AtprotoSyncConfig, SyncArgs } from './types.js';
import { installAtpMock, type StoredRecord } from '../test/helpers/atp-mock.js';
import { cleanup, makeTmpDir } from '../test/helpers/tmp.js';

const DID = 'did:plc:test1234567890';
const PUB = `at://${DID}/site.standard.publication/self`;
const OTHER_PUB = `at://${DID}/site.standard.publication/other`;
const ENV_KEYS = ['ATPROTO_APP_PASSWORD', 'ATP_IDENTIFIER', 'ATPROTO_IDENTIFIER', 'BLUESKY_CROSSPOST'];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

const config = (over: Partial<AtprotoSyncConfig> = {}): AtprotoSyncConfig => ({
  siteUrl: 'https://example.com',
  identifier: DID,
  html: { dir: 'dist', include: ['states/*/index.html'] },
  publication: { name: 'Example', description: 'desc' },
  ...over,
});

const args = (over: Partial<SyncArgs> = {}): SyncArgs => ({
  dryRun: false,
  force: false,
  postSlug: undefined,
  delete: false,
  ...over,
});

const publication: StoredRecord = {
  uri: PUB,
  value: { $type: 'site.standard.publication', url: 'https://example.com', name: 'Example', description: 'desc' },
};

function html(name: string, text = `${name} is legal.`, date = '2026-09-08T00:00:00.000Z') {
  return [
    '<!DOCTYPE html><html><head>',
    `<meta property="og:title" content="How is ${name}?">`,
    `<meta name="description" content="About ${name}.">`,
    `<meta property="og:image" content="https://example.com/cards/${name.toLowerCase()}.png">`,
    `<meta property="article:published_time" content="${date}">`,
    `</head><body><nav>Menu</nav><main><h1>${name}</h1><p>${text}</p></main></body></html>`,
  ].join('');
}

/** The record a previous sync would have stored for `name`. */
function storedDoc(name: string, rkey: string, over: Record<string, unknown> = {}): StoredRecord {
  const slug = name.toLowerCase();
  return {
    uri: `at://${DID}/site.standard.document/${rkey}`,
    value: {
      ...documentRecord({
        site: PUB,
        title: `How is ${name}?`,
        path: `/states/${slug}/`,
        publishedAt: '2026-09-08T00:00:00.000Z',
        description: `About ${name}.`,
        textContent: `${name}\n${name} is legal.`,
        coverImage: { $type: 'blob', ref: { $link: blobCid(PNG) }, mimeType: 'image/png', size: PNG.length },
      }),
      updatedAt: '2026-09-09T00:00:00.000Z',
      ...over,
    },
  };
}

function silence(t: import('node:test').TestContext) {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
}

describe('syncToAtproto with an html source', () => {
  let dir: string;
  let savedCwd: string;
  let savedEnv: Record<string, string | undefined>;

  const write = (file: string, body: string | Uint8Array) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  };
  const read = (file: string) => readFileSync(join(dir, file), 'utf8');
  const linkIn = (file: string) => read(file).match(/<link rel="site\.standard\.document" href="([^"]+)">/)?.[1];

  beforeEach(() => {
    savedCwd = process.cwd();
    savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    for (const k of ENV_KEYS) delete process.env[k];
    dir = makeTmpDir();
    process.chdir(dir);
    write('dist/states/ohio/index.html', html('Ohio'));
    write('dist/states/utah/index.html', html('Utah'));
    write('dist/cards/ohio.png', PNG);
    write('dist/cards/utah.png', PNG);
  });

  afterEach(() => {
    process.chdir(savedCwd);
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    cleanup(dir);
  });

  it('dry run reads pages, never logs in, and writes nothing', async (t) => {
    silence(t);
    const mock = installAtpMock(t);
    const results = await syncToAtproto(config(), args({ dryRun: true }));
    assert.deepStrictEqual(
      results.map((r) => [r.slug, r.action]),
      [
        ['/states/ohio/', 'created'],
        ['/states/utah/', 'created'],
      ],
    );
    assert.strictEqual(mock.calls.length, 0);
    assert.strictEqual(linkIn('dist/states/ohio/index.html'), undefined);
    assert.ok(!existsSync(join(dir, 'dist/.well-known')));
  });

  it('first run creates documents with cover images and writes link tags', async (t) => {
    silence(t);
    process.env.ATPROTO_APP_PASSWORD = 'pw';
    const mock = installAtpMock(t, { publications: [publication] });

    const results = await syncToAtproto(config(), args());
    assert.deepStrictEqual(results.map((r) => r.action), ['created', 'created']);

    const creates = mock
      .callsTo('com.atproto.repo.createRecord')
      .map((c) => c.body as { collection: string; record: Record<string, unknown> })
      .filter((b) => b.collection === 'site.standard.document');
    assert.strictEqual(creates.length, 2);
    const ohio = creates[0].record;
    assert.strictEqual(ohio.site, PUB);
    assert.strictEqual(ohio.path, '/states/ohio/');
    assert.strictEqual(ohio.title, 'How is Ohio?');
    assert.strictEqual(ohio.description, 'About Ohio.');
    assert.strictEqual(ohio.textContent, 'Ohio\nOhio is legal.');
    assert.strictEqual(ohio.content, undefined, 'no markdown body');
    assert.strictEqual((ohio.coverImage as { $type: string }).$type, 'blob');
    assert.strictEqual(mock.callsTo('com.atproto.repo.uploadBlob').length, 2);

    assert.match(linkIn('dist/states/ohio/index.html')!, new RegExp(`^at://${DID}/site\\.standard\\.document/`));
    assert.strictEqual(read('dist/.well-known/site.standard.publication').trim(), PUB);
    assert.ok(!existsSync(join(dir, 'atproto-state.json')), 'stateless');
  });

  it('leaves unchanged records and images alone but still writes link tags', async (t) => {
    silence(t);
    process.env.ATPROTO_APP_PASSWORD = 'pw';
    const mock = installAtpMock(t, {
      publications: [publication],
      documents: [storedDoc('Ohio', 'ohio1'), storedDoc('Utah', 'utah1')],
    });

    const results = await syncToAtproto(config(), args());
    assert.deepStrictEqual(results.map((r) => r.action), ['unchanged', 'unchanged']);
    assert.strictEqual(mock.callsTo('com.atproto.repo.uploadBlob').length, 0);
    assert.strictEqual(mock.callsTo('com.atproto.repo.putRecord').length, 0);
    assert.strictEqual(linkIn('dist/states/ohio/index.html'), `at://${DID}/site.standard.document/ohio1`);
    assert.strictEqual(linkIn('dist/states/utah/index.html'), `at://${DID}/site.standard.document/utah1`);
  });

  it('updates a record in place when the page text changed', async (t) => {
    silence(t);
    process.env.ATPROTO_APP_PASSWORD = 'pw';
    write('dist/states/ohio/index.html', html('Ohio', 'Ohio changed its law.'));
    const mock = installAtpMock(t, {
      publications: [publication],
      documents: [storedDoc('Ohio', 'ohio1'), storedDoc('Utah', 'utah1')],
    });

    const results = await syncToAtproto(config(), args());
    assert.deepStrictEqual(results.map((r) => [r.slug, r.action]), [
      ['/states/ohio/', 'updated'],
      ['/states/utah/', 'unchanged'],
    ]);
    const puts = mock.callsTo('com.atproto.repo.putRecord').map((c) => c.body as { rkey: string; collection: string; record: { textContent: string } });
    const docPuts = puts.filter((p) => p.collection === 'site.standard.document');
    assert.strictEqual(docPuts.length, 1);
    assert.strictEqual(docPuts[0].rkey, 'ohio1');
    assert.strictEqual(docPuts[0].record.textContent, 'Ohio\nOhio changed its law.');
    assert.strictEqual(mock.callsTo('com.atproto.repo.uploadBlob').length, 0, 'same image bytes');
  });

  it('re-uploads a cover image whose bytes changed', async (t) => {
    silence(t);
    process.env.ATPROTO_APP_PASSWORD = 'pw';
    write('dist/cards/utah.png', new Uint8Array([9, 9, 9]));
    const mock = installAtpMock(t, {
      publications: [publication],
      documents: [storedDoc('Ohio', 'ohio1'), storedDoc('Utah', 'utah1')],
    });
    const results = await syncToAtproto(config(), args());
    assert.deepStrictEqual(results.map((r) => r.action), ['unchanged', 'updated']);
    assert.strictEqual(mock.callsTo('com.atproto.repo.uploadBlob').length, 1);
  });

  it('skips pages without a publish date and honors excludes', async (t) => {
    silence(t);
    write('dist/states/draft/index.html', '<html><head><title>Draft</title></head><body><main>x</main></body></html>');
    write('dist/states/alias/index.html', html('Alias'));
    const results = await syncToAtproto(
      config({ html: { dir: 'dist', include: ['states/*/index.html'], exclude: ['states/alias/**'] } }),
      args({ dryRun: true }),
    );
    assert.deepStrictEqual(results.map((r) => [r.slug, r.action]), [
      ['states/draft/index.html', 'skipped'],
      ['/states/ohio/', 'created'],
      ['/states/utah/', 'created'],
    ]);
  });

  it('--delete removes only this publication’s documents with no page', async (t) => {
    silence(t);
    process.env.ATPROTO_APP_PASSWORD = 'pw';
    const mock = installAtpMock(t, {
      publications: [publication],
      documents: [
        storedDoc('Ohio', 'ohio1'),
        storedDoc('Utah', 'utah1'),
        storedDoc('Gone', 'gone1'),
        storedDoc('Elsewhere', 'else1', { site: OTHER_PUB }),
      ],
    });
    const results = await syncToAtproto(config(), args({ delete: true }));
    assert.deepStrictEqual(results.filter((r) => r.action === 'deleted').map((r) => r.slug), ['/states/gone/']);
    const deletes = mock.callsTo('com.atproto.repo.deleteRecord').map((c) => (c.body as { rkey: string }).rkey);
    assert.deepStrictEqual(deletes, ['gone1']);
  });

  it('--post limits the run to one page', async (t) => {
    silence(t);
    installAtpMock(t);
    const results = await syncToAtproto(config(), args({ dryRun: true, postSlug: 'states/utah' }));
    assert.deepStrictEqual(results.map((r) => r.slug), ['/states/utah/']);
  });

  it('rejects a config with both contentDir and html', async () => {
    await assert.rejects(
      syncToAtproto(config({ contentDir: 'content/blog', postPathPrefix: '/blog' }), args({ dryRun: true })),
      /either contentDir or html/,
    );
  });

  it('fails clearly when the site has not been built', async () => {
    await assert.rejects(
      syncToAtproto(config({ html: { dir: 'nope', include: ['**/*.html'] } }), args({ dryRun: true })),
      /Built site not found: nope/,
    );
  });
});
