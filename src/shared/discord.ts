import { z } from 'zod';

export const snowflakeSchema = z.string().regex(/^\d{17,20}$/);

export const destinationSchema = z.object({
  guildId: snowflakeSchema,
  testChannelId: snowflakeSchema,
});
export type Destination = z.infer<typeof destinationSchema>;

/** `offline` and `discord-error` are retried automatically; `invalid-token` needs the user. */
export type ConnectionFailure = 'invalid-token' | 'offline' | 'discord-error';

export type ConnectionState =
  | { status: 'no-token'; unreadable: boolean }
  | { status: 'connecting' }
  | { status: 'connected'; botName: string; tokenSaved: boolean }
  | { status: 'reconnecting' }
  | { status: ConnectionFailure };

export type ConnectResult = { ok: true } | { ok: false; reason: ConnectionFailure | 'busy' };

export interface GuildSummary {
  id: string;
  name: string;
}

export type ChannelPermission = 'view' | 'send' | 'embed' | 'attach' | 'history';

export interface ChannelSummary {
  id: string;
  name: string;
  kind: 'text' | 'announcement' | 'thread';
  /** Category for channels, parent channel for threads. */
  parentName: string | null;
  missingPermissions: ChannelPermission[];
  /** Needed for @everyone, @here and the roles that are not mentionable. */
  canMentionEveryone: boolean;
}

export interface RoleSummary {
  id: string;
  name: string;
  color: string | null;
  mentionable: boolean;
}

export interface EmojiSummary {
  id: string;
  name: string;
  animated: boolean;
}

export interface MemberSummary {
  id: string;
  name: string;
}

export const memberSearchSchema = z.object({
  guildId: snowflakeSchema,
  query: z.string().trim().min(1).max(100),
});

export const memberLookupSchema = z.object({ guildId: snowflakeSchema, userId: snowflakeSchema });

export interface GuildCatalog {
  channels: ChannelSummary[];
  roles: RoleSummary[];
  emojis: EmojiSummary[];
}
