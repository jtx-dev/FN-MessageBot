import { isAbsolute, join, relative } from 'node:path';
import { assetHashSchema } from '../shared/message.ts';

export const APP_SCHEME = 'app';
export const APP_ORIGIN = `${APP_SCHEME}://bundle`;

/** Serves the images added by the user. A separate host, so it never counts as the app itself. */
export const ASSET_ORIGIN = `${APP_SCHEME}://assets`;

/** The nonce is only for the styles that the text editor creates while running. */
export const contentSecurityPolicy = (nonce: string): string =>
  [
    "default-src 'none'",
    "script-src 'self'",
    `style-src 'self' 'nonce-${nonce}'`,
    `img-src 'self' data: https: ${ASSET_ORIGIN}`,
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');

/** Custom schemes have an opaque `origin` in Node, so it is rebuilt from its parts. */
export function hasOrigin(url: string, origin: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, host } = new URL(url);
  return `${protocol}//${host}` === origin;
}

export function isWebUrl(url: string): boolean {
  return URL.canParse(url) && ['http:', 'https:'].includes(new URL(url).protocol);
}

export function parseAssetUrl(url: string): string | null {
  if (!hasOrigin(url, ASSET_ORIGIN)) return null;
  const hash = new URL(url).pathname.slice(1);
  return assetHashSchema.safeParse(hash).success ? hash : null;
}

/** Maps an app:// URL to a file inside `root`, or null if it would escape from it. */
export function resolveBundledFile(root: string, url: string): string | null {
  if (!hasOrigin(url, APP_ORIGIN)) return null;
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  const file = join(root, pathname === '/' ? 'index.html' : pathname);
  const inside = relative(root, file);
  return inside === '' || inside.startsWith('..') || isAbsolute(inside) ? null : file;
}
