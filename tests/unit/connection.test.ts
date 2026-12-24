import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionManager } from '../../src/main/discord/connection.ts';
import { GatewayError, type Gateway, type GatewayEvents } from '../../src/main/discord/gateway.ts';
import type { ConnectionFailure } from '../../src/shared/discord.ts';
import type { StoredToken } from '../../src/main/storage/token-vault.ts';

/** Each login takes the next outcome: a failure, or null for success. */
let outcomes: (ConnectionFailure | null)[];
let gateways: { events: GatewayEvents; destroy: ReturnType<typeof vi.fn> }[];
let stored: StoredToken;
const save = vi.fn(() => true);
const clear = vi.fn();
const log = vi.fn();

function createManager() {
  return new ConnectionManager({
    vault: { load: () => stored, save, clear },
    onStateChange: vi.fn(),
    onCatalogChange: vi.fn(),
    log,
    createGateway: (events): Gateway => {
      const destroy = vi.fn(() => Promise.resolve());
      gateways.push({ events, destroy });
      return {
        login: () => {
          const failure = outcomes.shift() ?? null;
          return failure
            ? Promise.reject(new GatewayError(failure, 'test'))
            : Promise.resolve('Bot');
        },
        destroy,
        listGuilds: () => [],
        getCatalog: () => null,
        searchMembers: () => Promise.reject(new GatewayError('discord-error', 'HTTP 403')),
        getMember: () => Promise.resolve(null),
        post: () => Promise.resolve('1'),
      };
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  save.mockReturnValue(true);
  outcomes = [];
  gateways = [];
  stored = { status: 'ok', token: 'a.b.c' };
});
afterEach(() => {
  vi.useRealTimers();
});

const connected = { status: 'connected', botName: 'Bot', tokenSaved: true };

describe('ConnectionManager', () => {
  it('asks for a token on the first run', async () => {
    stored = { status: 'missing' };
    const manager = createManager();
    await manager.start();
    expect(manager.state).toEqual({ status: 'no-token', unreadable: false });
    expect(gateways).toHaveLength(0);
  });

  it('retries with growing delays while offline', async () => {
    outcomes = ['offline', 'discord-error', null];
    const manager = createManager();
    await manager.start();
    expect(manager.state).toEqual({ status: 'offline' });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(manager.state).toEqual({ status: 'discord-error' });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(gateways).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(manager.state).toEqual(connected);
  });

  it('does not retry an invalid token', async () => {
    outcomes = ['invalid-token'];
    const manager = createManager();
    await manager.start();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(manager.state).toEqual({ status: 'invalid-token' });
    expect(gateways).toHaveLength(1);
  });

  it('keeps the current connection when a new token fails', async () => {
    outcomes = [null, 'invalid-token'];
    const manager = createManager();
    await manager.start();
    expect(await manager.connect('x.y.z')).toEqual({ ok: false, reason: 'invalid-token' });
    expect(manager.state).toEqual(connected);
    expect(gateways[0]?.destroy).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('replaces the connection when a new token works', async () => {
    const manager = createManager();
    await manager.start();
    expect(await manager.connect(' Bot x.y.z\n')).toEqual({ ok: true });
    expect(save).toHaveBeenCalledWith('x.y.z');
    expect(gateways[0]?.destroy).toHaveBeenCalledOnce();
    gateways[0]?.events.onInvalidated();
    expect(manager.state).toEqual(connected);
  });

  it('stays connected but says so when the token cannot be encrypted', async () => {
    stored = { status: 'missing' };
    save.mockReturnValue(false);
    const manager = createManager();
    await manager.start();
    await manager.connect('x.y.z');
    expect(manager.state).toEqual({ ...connected, tokenSaved: false });
  });

  it('rejects text that is not a token without contacting Discord', async () => {
    const manager = createManager();
    expect(await manager.connect('hola')).toEqual({ ok: false, reason: 'invalid-token' });
    expect(gateways).toHaveLength(0);
  });

  it('starts over when discord.js takes too long to recover', async () => {
    const manager = createManager();
    await manager.start();
    gateways[0]?.events.onReconnecting();
    expect(manager.state).toEqual({ status: 'reconnecting' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(gateways[0]?.destroy).toHaveBeenCalledOnce();
    expect(gateways).toHaveLength(2);
    expect(manager.state).toEqual(connected);
  });

  it('cancels that restart after recovering', async () => {
    const manager = createManager();
    await manager.start();
    gateways[0]?.events.onReconnecting();
    gateways[0]?.events.onResumed();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(gateways).toHaveLength(1);
    expect(manager.state).toEqual(connected);
  });

  it('forgets the token and stops retrying', async () => {
    outcomes = ['offline'];
    const manager = createManager();
    await manager.start();
    manager.forgetToken();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(clear).toHaveBeenCalledOnce();
    expect(gateways).toHaveLength(1);
    expect(manager.state).toEqual({ status: 'no-token', unreadable: false });
  });

  it('returns null when Discord refuses the member search', async () => {
    const manager = createManager();
    expect(await manager.searchMembers('1', 'ana')).toBeNull();
    await manager.start();
    expect(await manager.searchMembers('1', 'ana')).toBeNull();
  });

  it('never logs the token', async () => {
    outcomes = [null, 'invalid-token'];
    const manager = createManager();
    await manager.start();
    await manager.connect('x.y.z');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/a\.b\.c|x\.y\.z/);
  });
});
