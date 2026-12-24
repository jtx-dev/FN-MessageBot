import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Asset } from '../../shared/message.ts';

const BINARY = 'application/octet-stream';

/** Trusts the bytes, never the file name. Only the image formats Discord shows. */
export function detectMime(data: Uint8Array): string {
  const head = Buffer.from(data.subarray(0, 12)).toString('latin1');
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP') return 'image/webp';
  return BINARY;
}

export class AssetStore {
  readonly #folder: string;
  readonly #db: DatabaseSync;

  constructor(folder: string, db: DatabaseSync) {
    this.#folder = folder;
    this.#db = db;
    mkdirSync(folder, { recursive: true });
  }

  /** Copies the content, named by its hash, so moving the original breaks nothing. */
  add(name: string, data: Uint8Array): Asset {
    const hash = createHash('sha256').update(data).digest('hex');
    const mime = detectMime(data);
    const path = this.path(hash);
    if (!existsSync(path)) {
      const temporary = `${path}.tmp`;
      writeFileSync(temporary, data);
      renameSync(temporary, path);
    }
    this.#db
      .prepare(
        'INSERT INTO assets (hash, size, mime, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (hash) DO NOTHING',
      )
      .run(hash, data.byteLength, mime, Date.now());
    return { hash, name: basename(name).slice(-255) || 'archivo', size: data.byteLength, mime };
  }

  path(hash: string): string {
    return join(this.#folder, hash);
  }

  mime(hash: string): string | null {
    const row = this.#db.prepare('SELECT mime FROM assets WHERE hash = ?').get(hash);
    return (row?.['mime'] as string | undefined) ?? null;
  }
}
