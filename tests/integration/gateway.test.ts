import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGateway, type Gateway } from '../../src/main/discord/gateway.ts';
import {
  CHANNELS,
  EMOJI_ID,
  FakeDiscord,
  GUILD_ID,
  MEMBER_ID,
  ROLE_ID,
  VALID_TOKEN,
} from '../support/fake-discord.ts';

let discord: FakeDiscord;
let gateway: Gateway;
const events = {
  onReconnecting: vi.fn(),
  onResumed: vi.fn(),
  onInvalidated: vi.fn(),
  onCatalogChange: vi.fn(),
  onError: vi.fn(),
};

beforeEach(async () => {
  vi.clearAllMocks();
  discord = new FakeDiscord();
  await discord.start();
  gateway = createGateway(events, discord.apiUrl);
});
afterEach(async () => {
  await gateway.destroy();
  await discord.stop();
});

describe('createGateway', () => {
  it('logs in and reads the server', async () => {
    expect(await gateway.login(VALID_TOKEN)).toBe('Bot simulado');
    expect(gateway.listGuilds()).toEqual([{ id: GUILD_ID, name: 'Servidor de prueba' }]);

    const catalog = gateway.getCatalog(GUILD_ID);
    expect(catalog?.channels).toEqual([
      {
        id: CHANNELS.readOnly,
        name: 'normas',
        kind: 'text',
        parentName: null,
        missingPermissions: ['send'],
        canMentionEveryone: false,
      },
      {
        id: CHANNELS.tests,
        name: 'bot-pruebas',
        kind: 'text',
        parentName: 'Comunidad',
        missingPermissions: [],
        canMentionEveryone: false,
      },
      {
        id: CHANNELS.thread,
        name: 'hilo de pruebas',
        kind: 'thread',
        parentName: 'bot-pruebas',
        missingPermissions: [],
        canMentionEveryone: false,
      },
      {
        id: CHANNELS.news,
        name: 'anuncios',
        kind: 'announcement',
        parentName: 'Comunidad',
        missingPermissions: [],
        canMentionEveryone: false,
      },
    ]);
    expect(catalog?.roles.map(({ name }) => name)).toEqual(['Bot', 'Jugadores']);
    expect(catalog?.roles[1]).toEqual({
      id: ROLE_ID,
      name: 'Jugadores',
      color: '#e8b54a',
      mentionable: true,
    });
    expect(gateway.getCatalog('999999999999999999')).toBeNull();
  });

  it('finds members by name and by ID', async () => {
    await gateway.login(VALID_TOKEN);
    const ana = { id: MEMBER_ID, name: 'Ana TFT' };
    expect(await gateway.searchMembers(GUILD_ID, 'an')).toEqual([ana]);
    expect(await gateway.searchMembers(GUILD_ID, 'zzz')).toEqual([]);
    expect(await gateway.getMember(GUILD_ID, MEMBER_ID)).toEqual(ana);
    expect(gateway.getCatalog(GUILD_ID)?.emojis).toEqual([
      { id: EMOJI_ID, name: 'zenshin', animated: false },
    ]);
  });

  it('classifies a rejected token', async () => {
    await expect(gateway.login('wrong.token.here')).rejects.toMatchObject({
      reason: 'invalid-token',
    });
  });

  it('classifies a Discord outage', async () => {
    discord.failWith = 503;
    await expect(gateway.login(VALID_TOKEN)).rejects.toMatchObject({ reason: 'discord-error' });
  });

  it('classifies a missing network', async () => {
    await discord.stop();
    try {
      await expect(gateway.login(VALID_TOKEN)).rejects.toMatchObject({ reason: 'offline' });
    } finally {
      await discord.start();
    }
  });

  it('reports a dropped connection and its recovery', async () => {
    await gateway.login(VALID_TOKEN);
    events.onResumed.mockClear();
    discord.closeSockets(4000);
    await vi.waitFor(() => {
      expect(events.onReconnecting).toHaveBeenCalled();
    });
    await vi.waitFor(
      () => {
        expect(events.onResumed).toHaveBeenCalled();
      },
      { timeout: 8000 },
    );
    expect(events.onInvalidated).not.toHaveBeenCalled();
  }, 10_000);

  it('reports a token revoked while connected', async () => {
    await gateway.login(VALID_TOKEN);
    discord.closeSockets(4004);
    await vi.waitFor(() => {
      expect(events.onInvalidated).toHaveBeenCalled();
    });
  });

  it('reports server changes', async () => {
    await gateway.login(VALID_TOKEN);
    events.onCatalogChange.mockClear();
    discord.renameGuild('Otro nombre');
    await vi.waitFor(() => {
      expect(events.onCatalogChange).toHaveBeenCalled();
    });
    expect(gateway.listGuilds()[0]?.name).toBe('Otro nombre');
  });
});
