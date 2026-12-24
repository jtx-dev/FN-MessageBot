import type { DatabaseSync } from 'node:sqlite';
import type { Notify } from '../../shared/mentions.ts';
import type { MessageDraft } from '../../shared/message.ts';

export interface SentMessage {
  messageId: string;
  guildId: string;
  channelId: string;
  draft: MessageDraft;
  notify: Notify;
  origin: 'test' | 'manual' | 'scheduled';
}

export class SentMessageStore {
  readonly #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  add({ messageId, guildId, channelId, draft, notify, origin }: SentMessage): void {
    // A retry with the same nonce returns the message that was already recorded.
    this.#db
      .prepare(
        `INSERT INTO sent_messages (message_id, guild_id, channel_id, draft, notify, origin, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (message_id) DO NOTHING`,
      )
      .run(
        messageId,
        guildId,
        channelId,
        JSON.stringify(draft),
        JSON.stringify(notify),
        origin,
        Date.now(),
      );
  }
}
