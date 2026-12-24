import { z } from 'zod';

// Limits are not enforced here: an unfinished draft must be saved even when it is too long.
const text = z.string().max(50_000);
const id = z.string().min(1).max(64);

export const assetHashSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const assetSchema = z.object({
  hash: assetHashSchema,
  name: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  mime: z.string().max(100),
});
export type Asset = z.infer<typeof assetSchema>;

export const imageSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('url'), url: text }),
  z.object({ kind: z.literal('file'), asset: assetSchema }),
]);
export type Image = z.infer<typeof imageSchema>;

export const fieldSchema = z.object({ id, name: text, value: text, inline: z.boolean() });
export type EmbedField = z.infer<typeof fieldSchema>;

export const embedSchema = z.object({
  id,
  color: z.number().int().min(0).max(0xffffff).nullable(),
  author: z.object({ name: text, url: text, icon: imageSchema.nullable() }),
  title: text,
  url: text,
  description: text,
  fields: z.array(fieldSchema).max(100),
  thumbnail: imageSchema.nullable(),
  image: imageSchema.nullable(),
  footer: z.object({ text: text, icon: imageSchema.nullable() }),
  timestamp: z.iso.datetime().nullable(),
});
export type Embed = z.infer<typeof embedSchema>;

export const buttonSchema = z.object({
  id,
  label: text,
  /** A Unicode emoji, a custom one as `<:name:id>`, or empty. */
  emoji: z.string().max(100),
  url: text,
});
export type LinkButton = z.infer<typeof buttonSchema>;

export const attachmentSchema = z.object({
  id,
  asset: assetSchema,
  altText: text,
  spoiler: z.boolean(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

export const messageDraftSchema = z.object({
  content: text,
  embeds: z.array(embedSchema).max(50),
  buttonRows: z.array(z.object({ id, buttons: z.array(buttonSchema).max(25) })).max(25),
  attachments: z.array(attachmentSchema).max(50),
});
export type MessageDraft = z.infer<typeof messageDraftSchema>;

const newId = () => crypto.randomUUID();

export function emptyDraft(): MessageDraft {
  return { content: '', embeds: [], buttonRows: [], attachments: [] };
}

export function newEmbed(): Embed {
  return {
    id: newId(),
    color: 0xe8b54a,
    author: { name: '', url: '', icon: null },
    title: '',
    url: '',
    description: '',
    fields: [],
    thumbnail: null,
    image: null,
    footer: { text: '', icon: null },
    timestamp: null,
  };
}

export function duplicateEmbed(embed: Embed): Embed {
  return {
    ...embed,
    id: newId(),
    fields: embed.fields.map((field) => ({ ...field, id: newId() })),
  };
}

export const newField = (): EmbedField => ({ id: newId(), name: '', value: '', inline: false });
export const newButton = (): LinkButton => ({ id: newId(), label: '', emoji: '', url: '' });
export const newButtonRow = () => ({ id: newId(), buttons: [newButton()] });
export const newAttachment = (asset: Asset): Attachment => ({
  id: newId(),
  asset,
  altText: '',
  spoiler: false,
});

export function embedImages(embed: Embed): Image[] {
  return [embed.author.icon, embed.thumbnail, embed.image, embed.footer.icon].filter(
    (image) => image !== null,
  );
}

/** Every file that travels with the message. Files reused by several embeds count once. */
export function draftFiles(draft: MessageDraft): Asset[] {
  const embedded = new Map<string, Asset>();
  for (const image of draft.embeds.flatMap(embedImages)) {
    if (image.kind === 'file') embedded.set(image.asset.hash, image.asset);
  }
  return [...draft.attachments.map(({ asset }) => asset), ...embedded.values()];
}

/** The characters Discord adds up across all the embeds of a message. */
export function embedLength(embed: Embed): number {
  return [
    embed.author.name,
    embed.title,
    embed.description,
    embed.footer.text,
    ...embed.fields.flatMap(({ name, value }) => [name, value]),
  ].reduce((total, value) => total + value.length, 0);
}

export function isEmbedEmpty(embed: Embed): boolean {
  return embedLength(embed) === 0 && !embed.image && !embed.thumbnail;
}

export function isDraftEmpty(draft: MessageDraft): boolean {
  return (
    !draft.content.trim() &&
    draft.embeds.length === 0 &&
    draft.buttonRows.length === 0 &&
    draft.attachments.length === 0
  );
}
