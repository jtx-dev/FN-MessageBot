import { DiscordAPIError, HTTPError } from 'discord.js';
import type { SendFailure } from '../../shared/sending.ts';

/** Failures that happen before anything reaches Discord. */
const NEVER_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH']);
const REQUEST_TOO_LARGE = 40005;

export class NotConnectedError extends Error {}

export function toSendFailure(error: unknown): { reason: SendFailure; detail: string } {
  if (error instanceof NotConnectedError) return { reason: 'not-connected', detail: 'No client' };
  if (error instanceof DiscordAPIError || error instanceof HTTPError) {
    const code = error instanceof DiscordAPIError ? error.code : 0;
    return {
      reason: code === REQUEST_TOO_LARGE ? 'too-large' : fromStatus(error.status),
      detail: `HTTP ${String(error.status)} ${String(code)}`,
    };
  }
  const code = errorCode(error);
  return { reason: NEVER_SENT.has(code) ? 'offline' : 'uncertain', detail: code || 'Unknown' };
}

function fromStatus(status: number): SendFailure {
  switch (status) {
    case 400:
      return 'invalid-message';
    case 401:
      return 'invalid-token';
    case 403:
      return 'permissions';
    case 404:
      return 'unknown-channel';
    case 413:
      return 'too-large';
    default:
      return 'discord-error';
  }
}

function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return '';
  if ('code' in error && typeof error.code === 'string') return error.code;
  if (error.cause) return errorCode(error.cause);
  return error instanceof AggregateError ? errorCode(error.errors[0]) : error.name;
}
