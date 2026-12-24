import { z } from 'zod';
import type { ChannelPermission } from './discord.ts';
import { snowflakeSchema } from './discord.ts';
import { notifySchema } from './mentions.ts';
import { draftFiles, messageDraftSchema, type MessageDraft } from './message.ts';

export const sendRequestSchema = z.object({
  /** Test messages go to the channel chosen in the settings and never notify anyone. */
  mode: z.enum(['test', 'live']),
  guildId: snowflakeSchema,
  channelId: snowflakeSchema,
  draft: messageDraftSchema,
  notify: notifySchema,
  /** Repeating a request with the same nonce does not publish the message twice. */
  nonce: z.string().regex(/^[\da-f]{24}$/),
});
export type SendRequest = z.infer<typeof sendRequestSchema>;

export type SendFailure =
  | 'busy'
  | 'not-connected'
  | 'unknown-channel'
  | 'permissions'
  | 'invalid-message'
  | 'missing-file'
  | 'too-large'
  | 'invalid-token'
  | 'offline'
  | 'discord-error'
  /** The connection was lost midway: the message may or may not have arrived. */
  | 'uncertain';

export type SendResult = { ok: true; url: string } | { ok: false; reason: SendFailure };

export function requiredPermissions(draft: MessageDraft): ChannelPermission[] {
  return [
    'view',
    'send',
    ...(draft.embeds.length > 0 ? (['embed'] as const) : []),
    ...(draftFiles(draft).length > 0 ? (['attach'] as const) : []),
  ];
}

/** Discord rejects a message that only has buttons. */
export function hasSendableContent(draft: MessageDraft): boolean {
  return draft.content.trim() !== '' || draft.embeds.length > 0 || draft.attachments.length > 0;
}
