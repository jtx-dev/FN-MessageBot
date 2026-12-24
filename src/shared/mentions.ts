import { z } from 'zod';
import { snowflakeSchema } from './discord.ts';
import { parseBlocks, walkInline } from './markdown.ts';

/** Discord accepts at most this many explicit users, and as many roles. */
export const MAX_NOTIFIED = 100;

export const notifySchema = z.object({
  users: z.array(snowflakeSchema).max(MAX_NOTIFIED),
  roles: z.array(snowflakeSchema).max(MAX_NOTIFIED),
  /** Covers both @everyone and @here, which Discord does not tell apart. */
  everyone: z.boolean(),
});
export type Notify = z.infer<typeof notifySchema>;

export const NOBODY: Notify = { users: [], roles: [], everyone: false };

export interface Mentions {
  users: string[];
  roles: string[];
  broadcasts: ('everyone' | 'here')[];
}

/** Only the message text counts: mentions inside embeds never notify. */
export function findMentions(content: string): Mentions {
  const users = new Set<string>();
  const roles = new Set<string>();
  const broadcasts = new Set<'everyone' | 'here'>();
  walkInline(parseBlocks(content), (node) => {
    if (node.type === 'broadcast') broadcasts.add(node.name);
    if (node.type === 'mention' && node.kind === 'user') users.add(node.id);
    if (node.type === 'mention' && node.kind === 'role') roles.add(node.id);
  });
  return { users: [...users], roles: [...roles], broadcasts: [...broadcasts] };
}

/** Drops anything that was approved but is no longer in the text. */
export function limitToMentioned(notify: Notify, content: string): Notify {
  const mentioned = findMentions(content);
  return {
    users: notify.users.filter((id) => mentioned.users.includes(id)),
    roles: notify.roles.filter((id) => mentioned.roles.includes(id)),
    everyone: notify.everyone && mentioned.broadcasts.length > 0,
  };
}
