import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { LIMITS } from '../../shared/limits.ts';
import {
  assetHashSchema,
  draftFiles,
  embedImages,
  type Asset,
  type MessageDraft,
} from '../../shared/message.ts';
import { newTemplateSchema, type NewTemplate } from '../../shared/templates.ts';
import type { AssetStore } from '../storage/assets.ts';

export const MAX_PACKAGE_BYTES = 200 * 1024 * 1024;

const packageSchema = z.object({
  format: z.literal('fn-messagebot-templates'),
  version: z.literal(1),
  templates: z.array(newTemplateSchema).min(1).max(1000),
  /** File contents in Base64, by hash. */
  assets: z.record(assetHashSchema, z.base64()),
});

export class PackageError extends Error {
  readonly reason: 'invalid-file' | 'too-large' | 'missing-file';

  constructor(reason: PackageError['reason']) {
    super(reason);
    this.reason = reason;
  }
}

/** One self-contained text file, with the images inside. */
export async function createPackage(
  templates: NewTemplate[],
  assetPath: (hash: string) => string,
): Promise<string> {
  const hashes = new Map(
    templates.flatMap(({ draft }) => draftFiles(draft)).map(({ hash, size }) => [hash, size]),
  );
  // Base64 takes four characters for every three bytes.
  const total = [...hashes.values()].reduce((sum, size) => sum + (size * 4) / 3, 0);
  if (total > MAX_PACKAGE_BYTES) throw new PackageError('too-large');

  const assets: Record<string, string> = {};
  for (const hash of hashes.keys()) {
    try {
      assets[hash] = (await readFile(assetPath(hash))).toString('base64');
    } catch {
      throw new PackageError('missing-file');
    }
  }
  return JSON.stringify({ format: 'fn-messagebot-templates', version: 1, templates, assets });
}

/**
 * The file may come from anyone: everything is checked before storing anything, and the
 * name, size and type of each image are taken from its content.
 */
export function readPackage(text: string, store: AssetStore): NewTemplate[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new PackageError('invalid-file');
  }
  const parsed = packageSchema.safeParse(json);
  if (!parsed.success) throw new PackageError('invalid-file');
  const { templates, assets } = parsed.data;

  const contents = new Map<string, Buffer>();
  for (const [hash, base64] of Object.entries(assets)) {
    const data = Buffer.from(base64, 'base64');
    const actual = createHash('sha256').update(data).digest('hex');
    if (actual !== hash || data.byteLength > LIMITS.fileBytes) {
      throw new PackageError('invalid-file');
    }
    contents.set(hash, data);
  }
  const used = templates.flatMap(({ draft }) => draftFiles(draft));
  if (used.some(({ hash }) => !contents.has(hash))) throw new PackageError('missing-file');

  const trusted = (asset: Asset): Asset => {
    const data = contents.get(asset.hash);
    if (!data) throw new PackageError('missing-file');
    return store.add(asset.name, data);
  };
  return templates.map((template) => ({
    ...template,
    draft: replaceAssets(template.draft, trusted),
  }));
}

function replaceAssets(draft: MessageDraft, change: (asset: Asset) => Asset): MessageDraft {
  const copy = structuredClone(draft);
  for (const attachment of copy.attachments) attachment.asset = change(attachment.asset);
  for (const image of copy.embeds.flatMap(embedImages)) {
    if (image.kind === 'file') image.asset = change(image.asset);
  }
  return copy;
}
