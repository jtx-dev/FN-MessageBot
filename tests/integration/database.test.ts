import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, schemaVersion } from '../../src/main/storage/database.ts';
import { SettingsStore } from '../../src/main/storage/settings.ts';

let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fn-db-'));
  file = join(folder, 'test.db');
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const FIRST = 'CREATE TABLE a (id INTEGER) STRICT; INSERT INTO a VALUES (7);';

describe('openDatabase', () => {
  it('keeps settings between sessions and defaults to dark', () => {
    let db = openDatabase(file);
    expect(new SettingsStore(db).getTheme()).toBe('dark');
    new SettingsStore(db).setTheme('light');
    db.close();

    db = openDatabase(file);
    expect(new SettingsStore(db).getTheme()).toBe('light');
    db.close();
    expect(existsSync(`${file}.v1.bak`)).toBe(false);
  });

  it('backs up the previous version before migrating', () => {
    openDatabase(file, [FIRST]).close();
    const db = openDatabase(file, [FIRST, 'DELETE FROM a;']);
    expect(schemaVersion(db)).toBe(2);
    db.close();

    const backup = new DatabaseSync(`${file}.v1.bak`);
    expect(schemaVersion(backup)).toBe(1);
    expect(backup.prepare('SELECT id FROM a').get()).toEqual({ id: 7 });
    backup.close();
  });

  it('leaves the data untouched when a migration fails', () => {
    openDatabase(file, [FIRST]).close();
    expect(() => openDatabase(file, [FIRST, 'DELETE FROM a; NOT SQL;'])).toThrow();

    const db = openDatabase(file, [FIRST]);
    expect(schemaVersion(db)).toBe(1);
    expect(db.prepare('SELECT id FROM a').get()).toEqual({ id: 7 });
    db.close();
  });

  it('refuses a database from a newer version', () => {
    openDatabase(file, [FIRST, 'DELETE FROM a;']).close();
    expect(() => openDatabase(file, [FIRST])).toThrow('versión más reciente');
  });
});
