import type { DatabaseSync } from 'node:sqlite';
import { themeSchema, type Theme } from '../../shared/app.ts';

export class SettingsStore {
  readonly #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  getTheme(): Theme {
    const row = this.#db.prepare('SELECT value FROM settings WHERE key = ?').get('theme');
    return themeSchema.catch('dark').parse(row?.['value']);
  }

  setTheme(theme: Theme): void {
    this.#db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      )
      .run('theme', theme);
  }
}
