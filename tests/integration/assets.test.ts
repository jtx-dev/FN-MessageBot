import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { emptyDraft, newEmbed } from '../../src/shared/message.ts';
import { AssetStore, detectMime } from '../../src/main/storage/assets.ts';
import { openDatabase } from '../../src/main/storage/database.ts';
import { DraftStore } from '../../src/main/storage/drafts.ts';

let folder: string;
let db: DatabaseSync;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fn-assets-'));
  db = openDatabase(join(folder, 'test.db'));
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

const PNG = Buffer.from('\x89PNG\r\n\x1a\n0000', 'latin1');

it('stores identical files once and never uses the original path', () => {
  const store = new AssetStore(join(folder, 'assets'), db);
  const first = store.add('../../logo.png', PNG);
  const second = store.add('copia.png', PNG);
  expect(first).toMatchObject({ name: 'logo.png', size: PNG.length, mime: 'image/png' });
  expect(second.hash).toBe(first.hash);
  expect(readdirSync(join(folder, 'assets'))).toEqual([first.hash]);
  expect(readFileSync(store.path(first.hash)).equals(PNG)).toBe(true);
  expect(store.mime(first.hash)).toBe('image/png');
});

it('detects the type from the content', () => {
  expect(detectMime(Buffer.from('<svg onload="x">'))).toBe('application/octet-stream');
  expect(detectMime(new Uint8Array())).toBe('application/octet-stream');
});

it('restores the draft and ignores a damaged one', () => {
  const drafts = new DraftStore(db);
  expect(drafts.load()).toBeNull();
  const draft = { ...emptyDraft(), content: 'Hola', embeds: [newEmbed()] };
  drafts.save(draft);
  expect(drafts.load()).toEqual(draft);
  db.exec(`UPDATE drafts SET data = '{"content":1}'`);
  expect(drafts.load()).toBeNull();
});
