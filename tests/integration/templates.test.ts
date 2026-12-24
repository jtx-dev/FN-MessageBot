import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AssetStore } from '../../src/main/storage/assets.ts';
import { openDatabase } from '../../src/main/storage/database.ts';
import { SettingsStore } from '../../src/main/storage/settings.ts';
import { TemplateStore } from '../../src/main/storage/templates.ts';
import { exampleTemplates } from '../../src/main/templates/examples.ts';
import { createPackage, readPackage } from '../../src/main/templates/package-file.ts';
import { emptyDraft, newAttachment, newEmbed } from '../../src/shared/message.ts';
import { newTemplateSchema, type NewTemplate } from '../../src/shared/templates.ts';
import { findProblems } from '../../src/shared/validation.ts';

let folder: string;
let db: DatabaseSync;
let store: TemplateStore;
let assets: AssetStore;
const PNG = Buffer.from('\x89PNG\r\n\x1a\n0000', 'latin1');

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fn-templates-'));
  db = openDatabase(join(folder, 'test.db'));
  store = new TemplateStore(db);
  assets = new AssetStore(join(folder, 'assets'), db);
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

const template = (name: string, content = ''): NewTemplate => ({
  name,
  folder: '',
  draft: { ...emptyDraft(), content },
});

describe('TemplateStore', () => {
  it('creates, edits, duplicates and deletes', () => {
    const id = store.create(template('Torneo 10', 'Hola\n\nmundo'));
    store.create(template('Torneo 2'));
    expect(store.list().map(({ name }) => name)).toEqual(['Torneo 2', 'Torneo 10']);
    expect(store.list()[1]?.excerpt).toBe('Hola mundo');

    store.rename({ id, name: 'Copa', folder: 'Eventos' });
    store.save({ id, draft: { ...emptyDraft(), content: 'Nuevo' } });
    expect(store.get(id)).toEqual({ ...template('Copa', 'Nuevo'), folder: 'Eventos' });

    store.duplicate(id);
    expect(store.list()[1]).toMatchObject({ name: 'Copa (copia)', folder: 'Eventos' });
    store.remove(id);
    expect(store.get(id)).toBeNull();
    expect(() => {
      store.save({ id, draft: emptyDraft() });
    }).toThrow('ya no existe');
  });

  it('adds valid examples only once', () => {
    const settings = new SettingsStore(db);
    expect([settings.claimExamples(), settings.claimExamples()]).toEqual([true, false]);
    for (const example of exampleTemplates()) {
      expect(newTemplateSchema.safeParse(example).success).toBe(true);
      expect(findProblems(example.draft)).toEqual([]);
    }
  });
});

describe('template files', () => {
  const withImages = (): NewTemplate => {
    const asset = assets.add('logo.png', PNG);
    return {
      name: 'Con imagen',
      folder: 'Eventos',
      draft: {
        ...emptyDraft(),
        attachments: [newAttachment(asset)],
        embeds: [{ ...newEmbed(), image: { kind: 'file', asset } }],
      },
    };
  };
  const other = () => new AssetStore(join(folder, 'other'), db);

  it('moves templates with their images to another computer', async () => {
    const original = withImages();
    const text = await createPackage([original], (hash) => assets.path(hash));
    expect(readPackage(text, other())).toEqual([original]);
    expect(readdirSync(join(folder, 'other'))).toHaveLength(1);
  });

  it('does not trust the declared name, size or type', async () => {
    const text = await createPackage([withImages()], (hash) => assets.path(hash));
    const altered = text
      .replaceAll('logo.png', '../../../evil.png')
      .replaceAll('image/png', 'text/html')
      .replaceAll(`"size":${String(PNG.length)}`, '"size":1');
    expect(readPackage(altered, other())[0]?.draft.attachments[0]?.asset).toMatchObject({
      name: 'evil.png',
      size: PNG.length,
      mime: 'image/png',
    });
  });

  it('rejects damaged or manipulated files without storing anything', async () => {
    const text = await createPackage([withImages()], (hash) => assets.path(hash));
    const hash = createHash('sha256').update(PNG).digest('hex');
    const encoded = PNG.toString('base64');
    const cases: [string, string][] = [
      ['no es json', 'invalid-file'],
      ['{}', 'invalid-file'],
      [text.replace('"version":1', '"version":2'), 'invalid-file'],
      [text.replaceAll(hash, '../../../../evil'), 'invalid-file'],
      [text.replace(encoded, Buffer.from('otro').toString('base64')), 'invalid-file'],
      [text.replace(`"${hash}":"${encoded}"`, ''), 'missing-file'],
    ];
    const target = other();
    for (const [content, reason] of cases) {
      expect(() => readPackage(content, target)).toThrow(reason);
    }
    expect(readdirSync(join(folder, 'other'))).toEqual([]);
  });

  it('reports an image that is no longer on disk', async () => {
    const original = withImages();
    rmSync(join(folder, 'assets'), { recursive: true });
    await expect(createPackage([original], (hash) => assets.path(hash))).rejects.toThrow(
      'missing-file',
    );
  });
});
