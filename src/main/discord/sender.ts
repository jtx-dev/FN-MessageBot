import { readFile } from 'node:fs/promises';
import type { Destination, GuildCatalog } from '../../shared/discord.ts';
import { NOBODY } from '../../shared/mentions.ts';
import {
  hasSendableContent,
  requiredPermissions,
  type SendRequest,
  type SendResult,
} from '../../shared/sending.ts';
import { findProblems } from '../../shared/validation.ts';
import type { Log } from '../logger.ts';
import type { SentMessage } from '../storage/sent-messages.ts';
import type { OutgoingFile } from './gateway.ts';
import { toPayload, type MessagePayload } from './payload.ts';
import { toSendFailure } from './send-errors.ts';

interface Dependencies {
  getCatalog: (guildId: string) => GuildCatalog | null;
  getDestination: () => Destination | null;
  /** Returns the ID of the published message. */
  post: (channelId: string, body: MessagePayload['body'], files: OutgoingFile[]) => Promise<string>;
  assetPath: (hash: string) => string;
  record: (message: SentMessage) => void;
  log: Log;
}

export class MessageSender {
  readonly #deps: Dependencies;
  #busy = false;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  async send(request: SendRequest): Promise<SendResult> {
    if (this.#busy) return { ok: false, reason: 'busy' };
    this.#busy = true;
    try {
      const result = await this.#send(request);
      this.#deps.log('send', result.ok ? 'ok' : result.reason);
      return result;
    } finally {
      this.#busy = false;
    }
  }

  async #send({
    mode,
    guildId,
    channelId,
    draft,
    notify,
    nonce,
  }: SendRequest): Promise<SendResult> {
    const test = mode === 'test';
    // The test channel comes from the settings, so a test can never land anywhere else.
    const target = test ? this.#deps.getDestination() : { guildId, testChannelId: channelId };
    if (!target) return { ok: false, reason: 'unknown-channel' };
    if (!hasSendableContent(draft) || findProblems(draft).length > 0) {
      return { ok: false, reason: 'invalid-message' };
    }
    const catalog = this.#deps.getCatalog(target.guildId);
    if (!catalog) return { ok: false, reason: 'not-connected' };
    const channel = catalog.channels.find(({ id }) => id === target.testChannelId);
    if (!channel) return { ok: false, reason: 'unknown-channel' };
    const required = requiredPermissions(draft);
    if (channel.missingPermissions.some((permission) => required.includes(permission))) {
      return { ok: false, reason: 'permissions' };
    }

    const approved = test ? NOBODY : notify;
    const { body, files } = toPayload(draft, approved);
    let outgoing: OutgoingFile[];
    try {
      outgoing = await Promise.all(
        files.map(async ({ name, asset }) => ({
          name,
          contentType: asset.mime,
          data: await readFile(this.#deps.assetPath(asset.hash)),
        })),
      );
    } catch {
      return { ok: false, reason: 'missing-file' };
    }

    let messageId: string;
    try {
      messageId = await this.#deps.post(
        channel.id,
        { ...body, nonce, enforce_nonce: true },
        outgoing,
      );
    } catch (error) {
      const { reason, detail } = toSendFailure(error);
      this.#deps.log('send-error', detail);
      return { ok: false, reason };
    }

    try {
      this.#deps.record({
        messageId,
        guildId: target.guildId,
        channelId: channel.id,
        draft,
        notify: approved,
        origin: test ? 'test' : 'manual',
      });
    } catch {
      // The message is already public, so reporting a failure would invite a duplicate.
      this.#deps.log('send-not-recorded');
    }
    return {
      ok: true,
      url: `https://discord.com/channels/${target.guildId}/${channel.id}/${messageId}`,
    };
  }
}
