import { AtpAgent } from '@atproto/api';
import { getPdsEndpoint, isValidDidDoc } from '@atproto/common-web';
import { ensurePublication, isPresent, listPublications } from './publication.js';
import type {
  BlobRef,
  CreatedDocument,
  DocumentInput,
  PublicationInput,
  PublicationSummary,
  StoredDocument,
} from './types.js';

const PUBLIC_API = 'https://public.api.bsky.app';

/**
 * A thin, owned wrapper around `AtpAgent` for the `site.standard.*` collections.
 * Construct via {@link AtprotoClient.login}.
 */
export class AtprotoClient {
  private agent: AtpAgent | null = null;
  /** DID of the authenticated repo. */
  readonly did: string;

  private constructor(did: string, agent: AtpAgent) {
    this.did = did;
    this.agent = agent;
  }

  /**
   * Resolve the identifier's PDS, log in, and return a ready client.
   * @param identifier ATProto handle or DID.
   * @param password App password (not the account password).
   */
  static async login(identifier: string, password: string): Promise<AtprotoClient> {
    const agent = new AtpAgent({ service: await resolvePds(identifier) });
    await agent.login({ identifier, password });
    const did = agent.session?.did;
    if (!did) throw new Error('Login failed: no DID in session');
    return new AtprotoClient(did, agent);
  }

  /** Return the underlying agent, or throw if not logged in. */
  getAgent(): AtpAgent {
    if (!this.agent) throw new Error('Not logged in');
    return this.agent;
  }

  /**
   * Ensure the `site.standard.publication` record for `input.url` exists and is
   * up to date. See {@link ensurePublication} in `publication.ts`.
   */
  async ensurePublication(input: PublicationInput, options: { force?: boolean } = {}): Promise<string> {
    return ensurePublication(this.getAgent(), this.did, input, options);
  }

  /** List all `site.standard.publication` records in the repo. */
  async listPublications(): Promise<PublicationSummary[]> {
    return listPublications(this.getAgent(), this.did);
  }

  /** List all `site.standard.document` records in the repo, following pagination. */
  async listDocuments(): Promise<StoredDocument[]> {
    const agent = this.getAgent();
    const docs: StoredDocument[] = [];
    let cursor: string | undefined;
    do {
      const res = await agent.com.atproto.repo.listRecords({
        repo: this.did,
        collection: 'site.standard.document',
        limit: 100,
        cursor,
      });
      for (const r of res.data.records) {
        const value = r.value as Record<string, unknown> &
          Pick<StoredDocument, 'path' | 'bskyPostRef'>;
        docs.push({
          uri: r.uri,
          rkey: r.uri.split('/').pop()!,
          path: value.path,
          bskyPostRef: value.bskyPostRef,
          value,
        });
      }
      cursor = res.data.records.length > 0 ? res.data.cursor : undefined;
    } while (cursor);
    return docs;
  }

  /** Upload a local file as a blob and return its blob ref. */
  async uploadBlob(bytes: Uint8Array, mimeType: string): Promise<BlobRef> {
    const res = await this.getAgent().uploadBlob(bytes, { encoding: mimeType });
    return toBlobJson(res.data.blob);
  }

  /** Create or overwrite a document at the given rkey. Returns its AT-URI. */
  async putDocument(rkey: string, input: DocumentInput): Promise<string> {
    const res = await this.getAgent().com.atproto.repo.putRecord({
      repo: this.did,
      collection: 'site.standard.document',
      rkey,
      record: documentRecord(input, { updatedAt: input.updatedAt ?? new Date().toISOString() }),
    });
    return res.data.uri;
  }

  /** Create a document with a server-assigned rkey. */
  async createDocument(input: DocumentInput): Promise<CreatedDocument> {
    const res = await this.getAgent().com.atproto.repo.createRecord({
      repo: this.did,
      collection: 'site.standard.document',
      record: documentRecord(input),
    });
    const rkey = res.data.uri.split('/').pop()!;
    return { uri: res.data.uri, rkey };
  }

  /** Delete the document with the given rkey. */
  async deleteDocument(rkey: string): Promise<void> {
    await this.getAgent().com.atproto.repo.deleteRecord({
      repo: this.did,
      collection: 'site.standard.document',
      rkey,
    });
  }
}

/** Build a `site.standard.document` record, stripping undefined fields. */
export function documentRecord(
  input: DocumentInput,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const record: Record<string, unknown> = {
    $type: 'site.standard.document',
    site: input.site,
    title: input.title,
    path: input.path,
    publishedAt: input.publishedAt,
    textContent: input.textContent,
    description: input.description,
    tags: input.tags,
    content:
      input.markdown === undefined
        ? undefined
        : {
            $type: 'site.standard.content.markdown',
            text: input.markdown,
            version: '1.0',
          },
    coverImage: input.coverImage,
    updatedAt: input.updatedAt,
    bskyPostRef: input.bskyPostRef,
    ...extra,
  };
  return Object.fromEntries(Object.entries(record).filter(([, v]) => isPresent(v)));
}

/**
 * Normalize an uploaded blob (a `BlobRef` class instance or its JSON form) to
 * plain JSON, so its CID can be compared with a locally computed one.
 */
export function toBlobJson(blob: unknown): BlobRef {
  const b = blob as { ref: unknown; mimeType: string; size: number; toJSON?: () => unknown };
  const ref = b.ref as { $link?: string; toString(): string };
  return {
    $type: 'blob',
    ref: { $link: typeof ref === 'object' && ref && '$link' in ref && ref.$link ? ref.$link : String(ref) },
    mimeType: b.mimeType,
    size: b.size,
  };
}

/** Resolve a handle to its DID via the public API. */
async function resolveHandle(handle: string): Promise<string> {
  const res = await fetch(
    `${PUBLIC_API}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`,
  );
  if (!res.ok) throw new Error(`Failed to resolve handle: ${handle}`);
  const data = (await res.json()) as { did: string };
  return data.did;
}

/** Resolve a DID to its PDS service endpoint via plc.directory or did:web. */
async function getPdsFromDid(did: string): Promise<string> {
  let didDoc: unknown;
  if (did.startsWith('did:plc:')) {
    const res = await fetch(`https://plc.directory/${did}`);
    if (!res.ok) throw new Error(`Failed to resolve DID: ${did}`);
    didDoc = await res.json();
  } else if (did.startsWith('did:web:')) {
    const domain = did.replace('did:web:', '');
    const res = await fetch(`https://${domain}/.well-known/did.json`);
    if (!res.ok) throw new Error(`Failed to resolve DID: ${did}`);
    didDoc = await res.json();
  } else {
    throw new Error(`Unsupported DID method: ${did}`);
  }
  if (!isValidDidDoc(didDoc)) throw new Error(`Invalid DID document for ${did}`);
  const endpoint = getPdsEndpoint(didDoc);
  if (!endpoint) throw new Error(`No PDS found for ${did}`);
  return endpoint;
}

/** Resolve an identifier (handle or DID) to its PDS service endpoint. */
async function resolvePds(identifier: string): Promise<string> {
  const did = identifier.startsWith('did:') ? identifier : await resolveHandle(identifier);
  return getPdsFromDid(did);
}
