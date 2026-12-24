import type { DatabaseSync } from 'node:sqlite';
import { themeSchema, type Theme } from '../../shared/app.ts';
import { destinationSchema, type Destination } from '../../shared/discord.ts';

export class SettingsStore {
  readonly #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  getTheme(): Theme {
    return themeSchema.catch('dark').parse(this.#get('theme'));
  }

  setTheme(theme: Theme): void {
    this.#set('theme', theme);
  }

  getDestination(): Destination | null {
    const stored = this.#get('destination');
    if (!stored) return null;
    return destinationSchema.nullable().catch(null).parse(JSON.parse(stored));
  }

  setDestination(destination: Destination): void {
    this.#set('destination', JSON.stringify(destination));
  }

  /** True only the first time, so deleted examples do not come back. */
  claimExamples(): boolean {
    if (this.#get('examples-added')) return false;
    this.#set('examples-added', '1');
    return true;
  }

  #get(key: string): string | undefined {
    const row = this.#db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row?.['value'] as string | undefined;
  }

  #set(key: string, value: string): void {
    this.#db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value);
  }
}
