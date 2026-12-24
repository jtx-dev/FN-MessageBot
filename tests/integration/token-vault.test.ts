import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLogger, redact } from '../../src/main/logger.ts';
import { TokenVault } from '../../src/main/storage/token-vault.ts';

let folder: string;
let file: string;
let available: boolean;
const cipher = {
  isEncryptionAvailable: () => available,
  encryptString: (text: string) => Buffer.from(Buffer.from(text).map((byte) => byte ^ 0xff)),
  decryptString: (data: Buffer) => {
    if (data.length === 0) throw new Error('Corrupt');
    return Buffer.from(data.map((byte) => byte ^ 0xff)).toString();
  },
};

beforeEach(() => {
  available = true;
  folder = mkdtempSync(join(tmpdir(), 'fn-vault-'));
  file = join(folder, 'token.bin');
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe('TokenVault', () => {
  it('stores the token encrypted', () => {
    const vault = new TokenVault(file, cipher);
    expect(vault.load()).toEqual({ status: 'missing' });
    expect(vault.save('a.b.c')).toBe(true);
    expect(readFileSync(file).includes('a.b.c')).toBe(false);
    expect(vault.load()).toEqual({ status: 'ok', token: 'a.b.c' });
    vault.clear();
    expect(vault.load()).toEqual({ status: 'missing' });
  });

  it('never writes plain text, and drops the previous token', () => {
    const vault = new TokenVault(file, cipher);
    vault.save('a.b.c');
    available = false;
    expect(vault.save('d.e.f')).toBe(false);
    expect(existsSync(file)).toBe(false);
  });

  it('reports a damaged file', () => {
    writeFileSync(file, '');
    expect(new TokenVault(file, cipher).load()).toEqual({ status: 'unreadable' });
  });
});

describe('logger', () => {
  const fakeToken = ['M'.repeat(26), 'a'.repeat(6), 'b'.repeat(38)].join('.');

  it('hides tokens', () => {
    expect(redact(`error ${fakeToken}!`)).toBe('error [token oculto]!');
  });

  it('rotates the file', () => {
    const path = join(folder, 'app.log');
    writeFileSync(path, 'x'.repeat(1024 * 1024 + 1));
    createLogger(path)('event', fakeToken);
    expect(existsSync(`${path}.1`)).toBe(true);
    expect(readFileSync(path, 'utf8')).toMatch(/event \[token oculto\]\n$/);
  });
});
