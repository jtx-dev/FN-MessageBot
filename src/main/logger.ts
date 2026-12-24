import { appendFileSync, existsSync, renameSync, statSync } from 'node:fs';

const MAX_BYTES = 1024 * 1024;
const TOKEN = /[\w-]{23,28}\.[\w-]{6}\.[\w-]{27,}/g;

export type Log = (event: string, detail?: string) => void;

export function redact(text: string): string {
  return text.replace(TOKEN, '[token oculto]');
}

/** Keeps the current file and one previous file. Never pass message content here. */
export function createLogger(path: string): Log {
  return (event, detail) => {
    const line = redact([new Date().toISOString(), event, detail].filter(Boolean).join(' '));
    try {
      if (existsSync(path) && statSync(path).size > MAX_BYTES) renameSync(path, `${path}.1`);
      appendFileSync(path, `${line.replace(/\s+/g, ' ')}\n`);
    } catch {
      // A full disk or a locked log must not stop the app.
    }
  };
}
