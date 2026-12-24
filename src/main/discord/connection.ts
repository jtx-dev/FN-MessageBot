import type {
  ConnectionFailure,
  ConnectionState,
  ConnectResult,
  GuildCatalog,
  GuildSummary,
  MemberSummary,
} from '../../shared/discord.ts';
import type { Log } from '../logger.ts';
import type { TokenVault } from '../storage/token-vault.ts';
import { NotConnectedError } from './send-errors.ts';
import { toGatewayError, type Gateway, type GatewayEvents } from './gateway.ts';

const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];
const RECONNECT_LIMIT_MS = 60_000;
const TOKEN_SHAPE = /^[\w-]+\.[\w-]+\.[\w-]+$/;

interface Dependencies {
  createGateway: (events: GatewayEvents) => Gateway;
  vault: Pick<TokenVault, 'load' | 'save' | 'clear'>;
  onStateChange: (state: ConnectionState) => void;
  onCatalogChange: () => void;
  log: Log;
}

type Attempt =
  { ok: true; gateway: Gateway; botName: string } | { ok: false; reason: ConnectionFailure };

export class ConnectionManager {
  readonly #deps: Dependencies;
  #state: ConnectionState = { status: 'connecting' };
  #active: Gateway | undefined;
  #token: string | undefined;
  #tokenSaved = false;
  #timer: NodeJS.Timeout | undefined;
  #failures = 0;
  #busy = false;
  /** Changes whenever a pending automatic attempt stops being relevant. */
  #epoch = 0;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  get state(): ConnectionState {
    return this.#state;
  }

  async start(): Promise<void> {
    const stored = this.#deps.vault.load();
    if (stored.status !== 'ok') {
      this.#setState({ status: 'no-token', unreadable: stored.status === 'unreadable' });
      return;
    }
    this.#token = stored.token;
    this.#tokenSaved = true;
    await this.#reconnect();
  }

  /** Tries a new token. The current connection is only replaced if the new one works. */
  async connect(input: string): Promise<ConnectResult> {
    if (this.#busy) return { ok: false, reason: 'busy' };
    const token = input.trim().replace(/^Bot\s+/i, '');
    if (!TOKEN_SHAPE.test(token)) return { ok: false, reason: 'invalid-token' };

    this.#busy = true;
    try {
      const attempt = await this.#attempt(token);
      if (!attempt.ok) return attempt;
      this.#cancelPending();
      this.#dropActive();
      this.#token = token;
      this.#tokenSaved = this.#save(token);
      this.#activate(attempt);
      return { ok: true };
    } finally {
      this.#busy = false;
    }
  }

  async retry(): Promise<void> {
    const { status } = this.#state;
    if (status === 'offline' || status === 'discord-error') await this.#reconnect();
  }

  forgetToken(): void {
    this.stop();
    this.#token = undefined;
    this.#deps.vault.clear();
    this.#setState({ status: 'no-token', unreadable: false });
  }

  stop(): void {
    this.#cancelPending();
    this.#dropActive();
  }

  listGuilds(): GuildSummary[] {
    return this.#active?.listGuilds() ?? [];
  }

  getCatalog(guildId: string): GuildCatalog | null {
    return this.#active?.getCatalog(guildId) ?? null;
  }

  async searchMembers(guildId: string, query: string): Promise<MemberSummary[] | null> {
    try {
      return (await this.#active?.searchMembers(guildId, query)) ?? null;
    } catch (error) {
      this.#deps.log('member-search-failed', toGatewayError(error).message);
      return null;
    }
  }

  async getMember(guildId: string, userId: string): Promise<MemberSummary | null> {
    try {
      return (await this.#active?.getMember(guildId, userId)) ?? null;
    } catch {
      return null;
    }
  }

  post(...args: Parameters<Gateway['post']>): Promise<string> {
    return this.#active?.post(...args) ?? Promise.reject(new NotConnectedError());
  }

  async #reconnect(): Promise<void> {
    const token = this.#token;
    if (!token) return;
    this.#cancelPending();
    const epoch = this.#epoch;
    this.#setState({ status: 'connecting' });

    const attempt = await this.#attempt(token);
    if (epoch !== this.#epoch) {
      if (attempt.ok) void attempt.gateway.destroy();
      return;
    }
    if (attempt.ok) {
      this.#activate(attempt);
      return;
    }
    this.#setState({ status: attempt.reason });
    if (attempt.reason === 'invalid-token') return;
    const delay = RETRY_DELAYS_MS[Math.min(this.#failures++, RETRY_DELAYS_MS.length - 1)];
    this.#timer = setTimeout(() => void this.#reconnect(), delay);
  }

  async #attempt(token: string): Promise<Attempt> {
    // Events only count once this gateway becomes the active one.
    const whenActive = (run: () => void) => () => {
      if (this.#active === gateway) run();
    };
    const gateway: Gateway = this.#deps.createGateway({
      onReconnecting: whenActive(() => {
        this.#handleReconnecting();
      }),
      onResumed: whenActive(() => {
        this.#handleResumed();
      }),
      onInvalidated: whenActive(() => {
        this.#cancelPending();
        this.#dropActive();
        this.#setState({ status: 'invalid-token' });
      }),
      onCatalogChange: whenActive(() => {
        this.#deps.onCatalogChange();
      }),
      onError: (detail) => {
        this.#deps.log('discord-error', detail);
      },
    });
    try {
      return { ok: true, gateway, botName: await gateway.login(token) };
    } catch (error) {
      const { reason, message } = toGatewayError(error);
      this.#deps.log('login-failed', `${reason} ${message}`);
      void gateway.destroy();
      return { ok: false, reason };
    }
  }

  #botName = '';

  #activate({ gateway, botName }: Extract<Attempt, { ok: true }>): void {
    this.#active = gateway;
    this.#botName = botName;
    this.#failures = 0;
    this.#setConnected();
  }

  #handleReconnecting(): void {
    if (this.#state.status === 'reconnecting') return;
    this.#setState({ status: 'reconnecting' });
    // discord.js recovers by itself; if it takes too long, start over from scratch.
    this.#timer = setTimeout(() => {
      this.#dropActive();
      void this.#reconnect();
    }, RECONNECT_LIMIT_MS);
  }

  #handleResumed(): void {
    if (this.#state.status !== 'reconnecting') return;
    this.#cancelPending();
    this.#setConnected();
  }

  #setConnected(): void {
    this.#setState({
      status: 'connected',
      botName: this.#botName,
      tokenSaved: this.#tokenSaved,
    });
    this.#deps.onCatalogChange();
  }

  #save(token: string): boolean {
    try {
      return this.#deps.vault.save(token);
    } catch {
      this.#deps.log('token-not-saved');
      return false;
    }
  }

  #cancelPending(): void {
    this.#epoch++;
    clearTimeout(this.#timer);
  }

  #dropActive(): void {
    const gateway = this.#active;
    this.#active = undefined;
    void gateway?.destroy();
  }

  #setState(state: ConnectionState): void {
    this.#state = state;
    this.#deps.log('connection', state.status);
    this.#deps.onStateChange(state);
  }
}
