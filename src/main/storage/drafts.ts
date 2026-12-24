import type { DatabaseSync } from 'node:sqlite';
import { messageDraftSchema, type MessageDraft } from '../../shared/message.ts';

const CURRENT = 'current';

export class DraftStore {
  readonly #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  load(): MessageDraft | null {
    const row = this.#db.prepare('SELECT data FROM drafts WHERE id = ?').get(CURRENT);
    if (!row) return null;
    return messageDraftSchema
      .nullable()
      .catch(null)
      .parse(JSON.parse(row['data'] as string));
  }

  save(draft: MessageDraft): void {
    this.#db
      .prepare(
        `INSERT INTO drafts (id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(CURRENT, JSON.stringify(draft), Date.now());
  }
}
