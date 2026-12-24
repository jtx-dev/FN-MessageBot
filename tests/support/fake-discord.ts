import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';

export const VALID_TOKEN = 'valid.token.one';
export const BOT_ID = '100000000000000001';
export const GUILD_ID = '200000000000000001';
export const CHANNELS = {
  category: '300000000000000001',
  tests: '300000000000000002',
  news: '300000000000000003',
  readOnly: '300000000000000004',
  voice: '300000000000000005',
  thread: '300000000000000006',
};
export const ROLE_ID = '400000000000000001';
export const EMOJI_ID = '600000000000000001';
export const MEMBER_ID = '700000000000000001';
const BOT_ROLE_ID = '400000000000000002';

// View, send, embed, attach, history and send in threads.
const PERMISSIONS = String(
  (1n << 10n) | (1n << 11n) | (1n << 14n) | (1n << 15n) | (1n << 16n) | (1n << 38n),
);

function role(id: string, name: string, position: number, extra: object = {}) {
  return {
    id,
    name,
    position,
    color: 0,
    colors: { primary_color: 0, secondary_color: null, tertiary_color: null },
    hoist: false,
    managed: false,
    mentionable: false,
    permissions: '0',
    flags: 0,
    ...extra,
  };
}

function channel(id: string, type: number, name: string, position: number, extra: object = {}) {
  return { id, type, name, position, guild_id: GUILD_ID, permission_overwrites: [], ...extra };
}

function guild() {
  const parent_id = CHANNELS.category;
  return {
    id: GUILD_ID,
    name: 'Servidor de prueba',
    owner_id: '500000000000000001',
    joined_at: '2026-01-01T00:00:00.000Z',
    member_count: 1,
    large: false,
    features: [],
    emojis: [{ id: EMOJI_ID, name: 'zenshin', animated: false, available: true, roles: [] }],
    stickers: [],
    presences: [],
    voice_states: [],
    stage_instances: [],
    guild_scheduled_events: [],
    roles: [
      role(GUILD_ID, '@everyone', 0),
      role(ROLE_ID, 'Jugadores', 1, {
        mentionable: true,
        color: 0xe8b54a,
        colors: { primary_color: 0xe8b54a, secondary_color: null, tertiary_color: null },
      }),
      role(BOT_ROLE_ID, 'Bot', 2, { permissions: PERMISSIONS, managed: true }),
    ],
    members: [
      {
        user: { id: BOT_ID, username: 'Bot simulado', discriminator: '0', avatar: null, bot: true },
        roles: [BOT_ROLE_ID],
        joined_at: '2026-01-01T00:00:00.000Z',
        flags: 0,
      },
    ],
    channels: [
      channel(CHANNELS.category, 4, 'Comunidad', 0),
      channel(CHANNELS.news, 5, 'anuncios', 1, { parent_id }),
      channel(CHANNELS.tests, 0, 'bot-pruebas', 0, { parent_id }),
      channel(CHANNELS.voice, 2, 'voz', 2, { parent_id }),
      channel(CHANNELS.readOnly, 0, 'normas', 3, {
        permission_overwrites: [{ id: BOT_ROLE_ID, type: 0, allow: '0', deny: String(1n << 11n) }],
      }),
    ],
    threads: [
      {
        id: CHANNELS.thread,
        type: 11,
        name: 'hilo de pruebas',
        guild_id: GUILD_ID,
        parent_id: CHANNELS.tests,
        owner_id: BOT_ID,
        thread_metadata: {
          archived: false,
          auto_archive_duration: 1440,
          archive_timestamp: '2026-01-01T00:00:00.000Z',
          locked: false,
        },
      },
    ],
  };
}

const MEMBER = {
  user: { id: MEMBER_ID, username: 'ana', discriminator: '0', avatar: null },
  nick: 'Ana TFT',
  roles: [],
  joined_at: '2026-01-01T00:00:00.000Z',
  flags: 0,
};

export interface PostedMessage {
  id: string;
  channelId: string;
  body: Record<string, unknown> & { nonce?: string };
  files: { name: string; size: number }[];
}

/** Just enough of Discord's REST API and gateway to exercise the real client. */
export class FakeDiscord {
  readonly validTokens = new Set([VALID_TOKEN]);
  /** When set, every REST request answers with this status. */
  failWith: number | undefined;
  denyMemberSearch = false;
  readonly messages: PostedMessage[] = [];
  /** Outcomes of the next posts: an error, or `drop` to publish and cut the connection. */
  readonly postOutcomes: ({ status: number; code: number } | 'drop')[] = [];
  readonly #http: Server;
  readonly #sockets: WebSocketServer;
  #port = 0;

  constructor() {
    this.#http = createServer((request, response) => {
      const token = request.headers.authorization?.replace('Bot ', '') ?? '';
      const reply = (status: number, body: object) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
      };
      if (this.failWith) reply(this.failWith, { message: 'Fallo simulado', code: 0 });
      else if (!this.validTokens.has(token)) reply(401, { message: '401: Unauthorized', code: 0 });
      else if (request.url?.endsWith('/gateway/bot')) {
        reply(200, {
          url: this.#gatewayUrl,
          shards: 1,
          session_start_limit: { total: 1000, remaining: 999, reset_after: 0, max_concurrency: 1 },
        });
      } else if (request.method === 'POST' && request.url?.endsWith('/messages')) {
        void this.#receive(request).then((message) => {
          const outcome = this.postOutcomes.shift();
          if (outcome === 'drop') {
            this.#publish(message);
            request.socket.destroy();
          } else if (outcome) reply(outcome.status, { message: 'Fallo', code: outcome.code });
          else reply(200, { id: this.#publish(message).id });
        });
      } else if (request.url?.includes('/members/search')) {
        const query = new URL(request.url, this.apiUrl).searchParams.get('query') ?? '';
        if (this.denyMemberSearch) reply(403, { message: 'Missing Access', code: 50001 });
        else reply(200, 'ana'.startsWith(query.toLowerCase()) ? [MEMBER] : []);
      } else if (request.url?.endsWith(`/members/${MEMBER_ID}`)) {
        reply(200, MEMBER);
      } else reply(404, { message: 'Unknown', code: 0 });
    });
    this.#sockets = new WebSocketServer({ server: this.#http });
    this.#sockets.on('connection', (socket) => {
      this.#serve(socket);
    });
  }

  get apiUrl(): string {
    return `http://127.0.0.1:${String(this.#port)}/api`;
  }

  get #gatewayUrl(): string {
    return `ws://127.0.0.1:${String(this.#port)}`;
  }

  async start(): Promise<void> {
    await new Promise<void>((done) => this.#http.listen(this.#port, '127.0.0.1', done));
    this.#port = (this.#http.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    this.closeSockets(1001);
    this.#http.closeAllConnections();
    await new Promise((done) => this.#http.close(done));
  }

  closeSockets(code: number): void {
    for (const socket of this.#sockets.clients) socket.close(code);
  }

  /** Sends an event to every connected client. */
  dispatch(type: string, data: object): void {
    for (const socket of this.#sockets.clients) this.#send(socket, 0, data, type);
  }

  renameGuild(name: string): void {
    this.dispatch('GUILD_UPDATE', { ...guild(), name });
  }

  async #receive(request: IncomingMessage): Promise<Omit<PostedMessage, 'id'>> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const channelId = request.url?.split('/').at(-2) ?? '';
    const type = request.headers['content-type'] ?? '';
    const data = Buffer.concat(chunks);
    if (!type.startsWith('multipart/')) {
      return { channelId, body: JSON.parse(data.toString()) as PostedMessage['body'], files: [] };
    }
    const form = await new Response(data, { headers: { 'Content-Type': type } }).formData();
    const files = [...form.values()].filter((value) => typeof value !== 'string');
    return {
      channelId,
      body: JSON.parse(form.get('payload_json') as string) as PostedMessage['body'],
      files: files.map(({ name, size }) => ({ name, size })),
    };
  }

  /** Like Discord with `enforce_nonce`: a repeated nonce returns the first message. */
  #publish(message: Omit<PostedMessage, 'id'>): PostedMessage {
    const repeated = this.messages.find(({ body }) => body.nonce === message.body.nonce);
    if (repeated) return repeated;
    const published = {
      ...message,
      id: String(800000000000000001n + BigInt(this.messages.length)),
    };
    this.messages.push(published);
    return published;
  }

  #sequence = 0;

  #send(socket: WebSocket, op: number, d: unknown, t: string | null = null): void {
    socket.send(JSON.stringify({ op, d, t, s: op === 0 ? ++this.#sequence : null }));
  }

  #serve(socket: WebSocket): void {
    socket.on('message', (data: Buffer) => {
      const { op, d } = JSON.parse(data.toString()) as { op: number; d: { token?: string } };
      if (op === 1) this.#send(socket, 11, null);
      if (op === 6) this.#send(socket, 0, {}, 'RESUMED');
      if (op !== 2) return;
      if (!this.validTokens.has(d.token ?? '')) {
        socket.close(4004);
        return;
      }
      this.#send(
        socket,
        0,
        {
          v: 10,
          user: {
            id: BOT_ID,
            username: 'Bot simulado',
            discriminator: '0',
            avatar: null,
            bot: true,
          },
          guilds: [{ id: GUILD_ID, unavailable: true }],
          session_id: 'session',
          resume_gateway_url: this.#gatewayUrl,
          shard: [0, 1],
          application: { id: BOT_ID, flags: 0 },
        },
        'READY',
      );
      this.#send(socket, 0, guild(), 'GUILD_CREATE');
    });
    this.#send(socket, 10, { heartbeat_interval: 30_000 });
  }
}
