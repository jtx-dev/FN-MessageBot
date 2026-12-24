import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGateway, type Gateway } from '../../src/main/discord/gateway.ts';
import { NotConnectedError } from '../../src/main/discord/send-errors.ts';
import { MessageSender } from '../../src/main/discord/sender.ts';
import { NOBODY } from '../../src/shared/mentions.ts';
import { emptyDraft, newAttachment, newButtonRow, newEmbed } from '../../src/shared/message.ts';
import type { SendFailure, SendRequest } from '../../src/shared/sending.ts';
import { CHANNELS, FakeDiscord, GUILD_ID, ROLE_ID, VALID_TOKEN } from '../support/fake-discord.ts';

let folder: string;
let discord: FakeDiscord;
let gateway: Gateway;
let sender: MessageSender;
const record = vi.fn();
const log = vi.fn();
const HASH = 'a'.repeat(64);

const request = (changes: Partial<SendRequest> = {}): SendRequest => ({
  mode: 'live',
  guildId: GUILD_ID,
  channelId: CHANNELS.news,
  draft: { ...emptyDraft(), content: `Hola <@&${ROLE_ID}>` },
  notify: { users: [], roles: [ROLE_ID], everyone: false },
  nonce: '0'.repeat(24),
  ...changes,
});

beforeEach(async () => {
  record.mockReset();
  log.mockReset();
  folder = mkdtempSync(join(tmpdir(), 'fn-send-'));
  writeFileSync(join(folder, HASH), 'contenido');
  discord = new FakeDiscord();
  await discord.start();
  const ignore = () => undefined;
  gateway = createGateway(
    {
      onReconnecting: ignore,
      onResumed: ignore,
      onInvalidated: ignore,
      onCatalogChange: ignore,
      onError: ignore,
    },
    discord.apiUrl,
  );
  await gateway.login(VALID_TOKEN);
  sender = new MessageSender({
    getCatalog: (id) => gateway.getCatalog(id),
    getDestination: () => ({ guildId: GUILD_ID, testChannelId: CHANNELS.tests }),
    post: (...args) => gateway.post(...args),
    assetPath: (hash) => join(folder, hash),
    record,
    log,
  });
});
afterEach(async () => {
  await gateway.destroy();
  await discord.stop();
  rmSync(folder, { recursive: true, force: true });
});

describe('MessageSender', () => {
  it('publishes with files and records it', async () => {
    const asset = { hash: HASH, name: 'reglas.txt', size: 9, mime: 'text/plain' };
    const draft = { ...request().draft, attachments: [newAttachment(asset)] };
    const result = await sender.send(request({ draft }));
    const [message] = discord.messages;
    expect(result).toEqual({
      ok: true,
      url: `https://discord.com/channels/${GUILD_ID}/${CHANNELS.news}/${message?.id ?? ''}`,
    });
    expect(message).toMatchObject({
      channelId: CHANNELS.news,
      files: [{ name: 'reglas.txt', size: 9 }],
      body: {
        enforce_nonce: true,
        allowed_mentions: { parse: [], users: [], roles: [ROLE_ID] },
      },
    });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: message?.id, origin: 'manual' }),
    );
  });

  it('sends tests to the test channel without notifying anyone', async () => {
    await sender.send(request({ mode: 'test' }));
    expect(discord.messages).toMatchObject([
      {
        channelId: CHANNELS.tests,
        body: { allowed_mentions: { parse: [], users: [], roles: [] } },
      },
    ]);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'test', notify: NOBODY }),
    );
  });

  it('publishes once when the connection drops after sending', async () => {
    discord.postOutcomes.push('drop');
    const first = await sender.send(request());
    // Whether discord.js retries by itself or the user does, the nonce avoids a duplicate.
    const second = await sender.send(request());
    expect([first.ok || first.reason, second.ok]).toEqual([
      expect.toBeOneOf([true, 'uncertain']),
      true,
    ]);
    expect(discord.messages).toHaveLength(1);
  });

  it('waits for a rate limit instead of failing', async () => {
    discord.postOutcomes.push({ status: 429, code: 0 });
    expect(await sender.send(request())).toMatchObject({ ok: true });
    expect(discord.messages).toHaveLength(1);
  });

  it('refuses a second send while one is in progress', async () => {
    const [first, second] = await Promise.all([sender.send(request()), sender.send(request())]);
    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, reason: 'busy' });
    expect(discord.messages).toHaveLength(1);
  });

  it.each<[SendFailure, number, number]>([
    ['invalid-message', 400, 50035],
    ['invalid-token', 401, 0],
    ['permissions', 403, 50013],
    ['unknown-channel', 404, 10003],
    ['too-large', 413, 40005],
  ])('explains %s', async (reason, status, code) => {
    discord.postOutcomes.push({ status, code });
    expect(await sender.send(request())).toEqual({ ok: false, reason });
    expect(record).not.toHaveBeenCalled();
  });

  it.each<[SendFailure, Partial<SendRequest>]>([
    ['permissions', { channelId: CHANNELS.readOnly }],
    ['unknown-channel', { channelId: CHANNELS.voice }],
    ['not-connected', { guildId: '999999999999999999' }],
    ['invalid-message', { draft: emptyDraft() }],
    ['invalid-message', { draft: { ...emptyDraft(), buttonRows: [newButtonRow()] } }],
    ['invalid-message', { draft: { ...emptyDraft(), embeds: [newEmbed()] } }],
    [
      'missing-file',
      {
        draft: {
          ...emptyDraft(),
          attachments: [
            newAttachment({ hash: 'b'.repeat(64), name: 'x', size: 1, mime: 'text/plain' }),
          ],
        },
      },
    ],
  ])('stops before contacting Discord: %s', async (reason, changes) => {
    expect(await sender.send(request(changes))).toEqual({ ok: false, reason });
    expect(discord.messages).toHaveLength(0);
  });

  it('distinguishes a missing network from an uncertain result', async () => {
    const failing = (error: Error) =>
      new MessageSender({
        getCatalog: (id) => gateway.getCatalog(id),
        getDestination: () => null,
        post: () => Promise.reject(error),
        assetPath: (hash) => hash,
        record,
        log,
      }).send(request());
    const withCode = (code: string) => Object.assign(new Error('x'), { code });
    expect(await failing(withCode('ENOTFOUND'))).toMatchObject({ reason: 'offline' });
    expect(await failing(withCode('ECONNRESET'))).toMatchObject({ reason: 'uncertain' });
    expect(await failing(new NotConnectedError())).toMatchObject({ reason: 'not-connected' });
  });

  it('still succeeds when the history cannot be written, and never logs the text', async () => {
    record.mockImplementation(() => {
      throw new Error('disk full');
    });
    expect(await sender.send(request())).toMatchObject({ ok: true });
    expect(JSON.stringify(log.mock.calls)).not.toContain('Hola');
  });
});
