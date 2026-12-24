import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasOrigin, isWebUrl, resolveBundledFile } from '../../src/main/security.ts';

const root = resolve('bundle-root');

describe('resolveBundledFile', () => {
  it('serves the index and nested files', () => {
    expect(resolveBundledFile(root, 'app://bundle/')).toBe(join(root, 'index.html'));
    expect(resolveBundledFile(root, 'app://bundle/assets/a.js')).toBe(join(root, 'assets', 'a.js'));
  });

  it.each([
    'app://bundle/..%2f..%2fsecret.txt',
    'app://bundle/..%5c..%5csecret.txt',
    'app://bundle/%E0%A4%A',
    'app://other/index.html',
    'file:///C:/secret.txt',
  ])('rejects %s', (url) => {
    expect(resolveBundledFile(root, url)).toBeNull();
  });
});

describe('URL checks', () => {
  it('compares the whole origin', () => {
    expect(hasOrigin('app://bundle/x', 'app://bundle')).toBe(true);
    expect(hasOrigin('app://bundle.evil/x', 'app://bundle')).toBe(false);
    expect(hasOrigin('no es una url', 'app://bundle')).toBe(false);
  });

  it('only opens web links', () => {
    expect(isWebUrl('https://discord.com')).toBe(true);
    expect(isWebUrl('file:///C:/Windows')).toBe(false);
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
  });
});
