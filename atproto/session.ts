import type { AtprotoClient as Client } from './client.js';
import { AtprotoClient } from './client.js';
import type { AtprotoSyncConfig, SyncArgs } from './types.js';

/**
 * Check credentials and log in for a sync run. A dry run needs neither and
 * never logs in (the client is `null`).
 */
export async function openSession(config: AtprotoSyncConfig, args: SyncArgs): Promise<Client | null> {
  const appPassword = process.env.ATPROTO_APP_PASSWORD;
  const identifier =
    config.identifier ?? process.env.ATP_IDENTIFIER ?? process.env.ATPROTO_IDENTIFIER;

  if (!args.dryRun) {
    if (!appPassword) {
      throw new Error('Missing ATPROTO_APP_PASSWORD (create at https://bsky.app/settings/app-passwords)');
    }
    if (!identifier) {
      throw new Error('Missing identifier: set ATP_IDENTIFIER env or atproto.config.ts identifier');
    }
  } else if (!identifier) {
    console.warn('DRY RUN: set ATP_IDENTIFIER to preview login target');
  }

  if (identifier && appPassword && !args.dryRun) {
    console.log(`Logging in as ${identifier}…`);
    const client = await AtprotoClient.login(identifier, appPassword);
    console.log(`  DID: ${client.did}`);
    return client;
  }
  if (args.dryRun) console.log(`Would log in as ${identifier ?? '(set ATP_IDENTIFIER)'}`);
  return null;
}
