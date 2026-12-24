import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

/** The part of Electron's safeStorage that is needed, so tests can replace it. */
export interface Cipher {
  isEncryptionAvailable(): boolean;
  encryptString(text: string): Buffer;
  decryptString(data: Buffer): string;
}

export type StoredToken = { status: 'missing' | 'unreadable' } | { status: 'ok'; token: string };

export class TokenVault {
  readonly #path: string;
  readonly #cipher: Cipher;

  constructor(path: string, cipher: Cipher) {
    this.#path = path;
    this.#cipher = cipher;
  }

  load(): StoredToken {
    if (!existsSync(this.#path)) return { status: 'missing' };
    try {
      return { status: 'ok', token: this.#cipher.decryptString(readFileSync(this.#path)) };
    } catch {
      return { status: 'unreadable' };
    }
  }

  /** Returns false, without writing anything, when the token cannot be encrypted. */
  save(token: string): boolean {
    // An older token must not come back on the next start.
    this.clear();
    if (!this.#cipher.isEncryptionAvailable()) return false;
    const temporary = `${this.#path}.tmp`;
    writeFileSync(temporary, this.#cipher.encryptString(token));
    renameSync(temporary, this.#path);
    return true;
  }

  clear(): void {
    rmSync(this.#path, { force: true });
  }
}
