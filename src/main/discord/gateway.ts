import {
  ChannelType,
  Client,
  DiscordAPIError,
  DiscordjsError,
  DiscordjsErrorCodes,
  Events,
  GatewayIntentBits,
  HTTPError,
  PermissionFlagsBits,
  Routes,
  type RESTPostAPIChannelMessageJSONBody,
  type RESTPostAPIChannelMessageResult,
  type Guild,
  type GuildBasedChannel,
  type GuildMember,
} from 'discord.js';
import type {
  ChannelPermission,
  ChannelSummary,
  ConnectionFailure,
  GuildCatalog,
  GuildSummary,
  MemberSummary,
} from '../../shared/discord.ts';

const READY_TIMEOUT_MS = 30_000;
/** Long enough to upload 25 MiB over a slow connection. */
const REQUEST_TIMEOUT_MS = 120_000;
const AUTHENTICATION_FAILED = 4004;

export interface GatewayEvents {
  onReconnecting(): void;
  onResumed(): void;
  onInvalidated(): void;
  onCatalogChange(): void;
  onError(detail: string): void;
}

export interface OutgoingFile {
  name: string;
  contentType: string;
  data: Buffer;
}

export interface Gateway {
  /** Resolves with the bot name once the server list is available. */
  login(token: string): Promise<string>;
  destroy(): Promise<void>;
  listGuilds(): GuildSummary[];
  getCatalog(guildId: string): GuildCatalog | null;
  searchMembers(guildId: string, query: string): Promise<MemberSummary[]>;
  getMember(guildId: string, userId: string): Promise<MemberSummary | null>;
  /** Returns the ID of the published message. */
  post(
    channelId: string,
    body: RESTPostAPIChannelMessageJSONBody,
    files: OutgoingFile[],
  ): Promise<string>;
}

export class GatewayError extends Error {
  readonly reason: ConnectionFailure;

  constructor(reason: ConnectionFailure, detail: string) {
    super(detail);
    this.reason = reason;
  }
}

export function toGatewayError(error: unknown): GatewayError {
  if (error instanceof GatewayError) return error;
  if (error instanceof DiscordjsError && error.code === DiscordjsErrorCodes.TokenInvalid) {
    return new GatewayError('invalid-token', error.code);
  }
  if (error instanceof DiscordAPIError || error instanceof HTTPError) {
    const reason = error.status === 401 ? 'invalid-token' : 'discord-error';
    return new GatewayError(reason, `HTTP ${String(error.status)}`);
  }
  return new GatewayError('offline', error instanceof Error ? error.name : 'Unknown');
}

/** `apiUrl` is only set by tests, to replace Discord with a local server. */
export function createGateway(events: GatewayEvents, apiUrl?: string): Gateway {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    rest: { timeout: REQUEST_TIMEOUT_MS, ...(apiUrl ? { api: apiUrl } : {}) },
  });

  client.on(Events.Error, (error) => {
    events.onError(error.name);
  });
  client.on(Events.ShardError, (error) => {
    events.onError(error.name);
  });
  client.on(Events.ShardReconnecting, () => {
    events.onReconnecting();
  });
  client.on(Events.ShardResume, () => {
    events.onResumed();
  });
  client.on(Events.ShardReady, () => {
    events.onResumed();
  });
  client.on(Events.Invalidated, () => {
    events.onInvalidated();
  });
  client.on(Events.ShardDisconnect, ({ code }) => {
    if (code === AUTHENTICATION_FAILED) events.onInvalidated();
    else events.onReconnecting();
  });
  for (const name of [
    Events.GuildCreate,
    Events.GuildDelete,
    Events.GuildUpdate,
    Events.GuildAvailable,
    Events.GuildUnavailable,
    Events.ChannelCreate,
    Events.ChannelDelete,
    Events.ChannelUpdate,
    Events.ThreadCreate,
    Events.ThreadDelete,
    Events.ThreadUpdate,
    Events.GuildRoleCreate,
    Events.GuildRoleDelete,
    Events.GuildRoleUpdate,
    Events.GuildEmojiCreate,
    Events.GuildEmojiDelete,
    Events.GuildEmojiUpdate,
  ]) {
    client.on(name as string, () => {
      events.onCatalogChange();
    });
  }

  return {
    async login(token) {
      let timer: NodeJS.Timeout | undefined;
      try {
        const ready = new Promise<string>((resolve, reject) => {
          client.once(Events.ClientReady, ({ user }) => {
            resolve(user.username);
          });
          client.once(Events.ShardDisconnect, ({ code }) => {
            const reason = code === AUTHENTICATION_FAILED ? 'invalid-token' : 'discord-error';
            reject(new GatewayError(reason, `WS ${String(code)}`));
          });
          timer = setTimeout(() => {
            reject(new GatewayError('discord-error', 'Ready timeout'));
          }, READY_TIMEOUT_MS);
        });
        const [name] = await Promise.all([ready, client.login(token)]);
        return name;
      } catch (error) {
        throw toGatewayError(error);
      } finally {
        clearTimeout(timer);
      }
    },
    destroy: () => client.destroy(),
    listGuilds: () =>
      client.guilds.cache
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    getCatalog(guildId) {
      const guild = client.guilds.cache.get(guildId);
      // `guild.available` can stay false after loading. A loaded server always has roles.
      return guild?.roles.cache.size ? readCatalog(guild) : null;
    },
    async searchMembers(guildId, query) {
      const found = await client.guilds.cache.get(guildId)?.members.search({ query, limit: 10 });
      return found?.map(summarizeMember) ?? [];
    },
    async getMember(guildId, userId) {
      const member = await client.guilds.cache.get(guildId)?.members.fetch(userId);
      return member ? summarizeMember(member) : null;
    },
    async post(channelId, body, files) {
      const message = (await client.rest.post(Routes.channelMessages(channelId), {
        body,
        files,
      })) as RESTPostAPIChannelMessageResult;
      return message.id;
    },
  };
}

const summarizeMember = ({ id, displayName }: GuildMember): MemberSummary => ({
  id,
  name: displayName,
});

function readCatalog(guild: Guild): GuildCatalog {
  const channels = [...guild.channels.cache.values()]
    .sort((a, b) => sortKey(a) - sortKey(b))
    .flatMap((channel) => summarizeChannel(channel) ?? []);
  const roles = [...guild.roles.cache.values()]
    .filter((role) => role.id !== guild.id)
    .sort((a, b) => b.position - a.position)
    .map((role) => ({
      id: role.id,
      name: role.name,
      color: role.colors.primaryColor
        ? `#${role.colors.primaryColor.toString(16).padStart(6, '0')}`
        : null,
      mentionable: role.mentionable,
    }));
  const emojis = [...guild.emojis.cache.values()]
    .filter(({ available }) => available !== false)
    .map(({ id, name, animated }) => ({ id, name, animated }));
  return { channels, roles, emojis };
}

/** Follows the order of the Discord sidebar: category, channel, then its threads. */
function sortKey(channel: GuildBasedChannel): number {
  if (channel.isThread()) return channel.parent ? sortKey(channel.parent) + 0.5 : Infinity;
  const category = channel.parent && 'rawPosition' in channel.parent ? channel.parent : null;
  return (category ? category.rawPosition + 1 : 0) * 1000 + channel.rawPosition;
}

function summarizeChannel(channel: GuildBasedChannel): ChannelSummary | null {
  let kind: ChannelSummary['kind'];
  if (channel.isThread()) kind = 'thread';
  else if (channel.type === ChannelType.GuildText) kind = 'text';
  else if (channel.type === ChannelType.GuildAnnouncement) kind = 'announcement';
  else return null;

  const required: Record<ChannelPermission, bigint> = {
    view: PermissionFlagsBits.ViewChannel,
    send:
      kind === 'thread'
        ? PermissionFlagsBits.SendMessagesInThreads
        : PermissionFlagsBits.SendMessages,
    embed: PermissionFlagsBits.EmbedLinks,
    attach: PermissionFlagsBits.AttachFiles,
    history: PermissionFlagsBits.ReadMessageHistory,
  };
  const me = channel.guild.members.me;
  const granted = me ? channel.permissionsFor(me) : null;
  return {
    id: channel.id,
    name: channel.name,
    kind,
    parentName: channel.parent?.name ?? null,
    missingPermissions: (Object.keys(required) as ChannelPermission[]).filter(
      (key) => !granted?.has(required[key]),
    ),
    canMentionEveryone: granted?.has(PermissionFlagsBits.MentionEveryone) ?? false,
  };
}
