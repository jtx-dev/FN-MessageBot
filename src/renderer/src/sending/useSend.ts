import { useRef, useState } from 'react';
import type { SendRequest } from '../../../shared/sending.ts';
import { SEND_FAILURES } from './messages.ts';

export type SendStatus =
  | { kind: 'sending' }
  | { kind: 'sent'; url: string; test: boolean }
  | { kind: 'failed'; message: string };

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function useSend() {
  const [status, setStatus] = useState<SendStatus>();
  /** Reused while retrying the very same message, so Discord can discard a duplicate. */
  const pending = useRef<{ key: string; nonce: string }>(undefined);

  async function send(message: Omit<SendRequest, 'nonce'>): Promise<boolean> {
    const key = JSON.stringify(message);
    if (pending.current?.key !== key) pending.current = { key, nonce: newNonce() };
    setStatus({ kind: 'sending' });
    try {
      const result = await window.api.sendMessage({ ...message, nonce: pending.current.nonce });
      if (!result.ok) {
        setStatus({ kind: 'failed', message: SEND_FAILURES[result.reason] });
        return false;
      }
      // The next identical message is a new one on purpose.
      pending.current = undefined;
      setStatus({ kind: 'sent', url: result.url, test: message.mode === 'test' });
      return true;
    } catch {
      setStatus({ kind: 'failed', message: SEND_FAILURES.uncertain });
      return false;
    }
  }

  return { status, send };
}
