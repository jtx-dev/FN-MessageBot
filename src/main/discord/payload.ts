import {
  ButtonStyle,
  ComponentType,
  type APIButtonComponentWithURL,
  type APIEmbed,
  type RESTPostAPIChannelMessageJSONBody,
} from 'discord.js';
import { limitToMentioned, type Notify } from '../../shared/mentions.ts';
import type { Asset, Embed, Image, LinkButton, MessageDraft } from '../../shared/message.ts';

export interface PayloadFile {
  name: string;
  asset: Asset;
}

export interface MessagePayload {
  body: RESTPostAPIChannelMessageJSONBody;
  /** In the same order as `body.attachments`. */
  files: PayloadFile[];
}

const EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

/** Discord rewrites unusual names, which would break the `attachment://` references. */
function safeName(asset: Asset, used: Set<string>): string {
  const cleaned = asset.name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^[._]+/, '');
  const dot = cleaned.lastIndexOf('.');
  const stem = (dot > 0 ? cleaned.slice(0, dot) : cleaned).slice(0, 80) || 'archivo';
  const extension = EXTENSIONS[asset.mime] ?? (dot > 0 ? cleaned.slice(dot).slice(0, 20) : '');
  let name = stem + extension;
  for (let copy = 2; used.has(name.toLowerCase()); copy++) {
    name = `${stem}-${String(copy)}${extension}`;
  }
  used.add(name.toLowerCase());
  return name;
}

function toButton({ label, emoji, url }: LinkButton): APIButtonComponentWithURL {
  const custom = /^<(a?):(\w+):(\d+)>$/.exec(emoji);
  return {
    type: ComponentType.Button,
    style: ButtonStyle.Link,
    url,
    ...(label.trim() ? { label } : {}),
    ...(custom
      ? { emoji: { name: custom[2] ?? '', id: custom[3] ?? '', animated: custom[1] === 'a' } }
      : emoji
        ? { emoji: { name: emoji } }
        : {}),
  };
}

function toEmbed(embed: Embed, imageUrl: (image: Image) => string): APIEmbed {
  const { author, footer } = embed;
  return {
    ...(embed.color !== null ? { color: embed.color } : {}),
    ...(embed.title ? { title: embed.title } : {}),
    ...(embed.url ? { url: embed.url } : {}),
    ...(embed.description ? { description: embed.description } : {}),
    ...(author.name
      ? {
          author: {
            name: author.name,
            ...(author.url ? { url: author.url } : {}),
            ...(author.icon ? { icon_url: imageUrl(author.icon) } : {}),
          },
        }
      : {}),
    fields: embed.fields.map(({ name, value, inline }) => ({ name, value, inline })),
    ...(embed.thumbnail ? { thumbnail: { url: imageUrl(embed.thumbnail) } } : {}),
    ...(embed.image ? { image: { url: imageUrl(embed.image) } } : {}),
    ...(footer.text
      ? {
          footer: {
            text: footer.text,
            ...(footer.icon ? { icon_url: imageUrl(footer.icon) } : {}),
          },
        }
      : {}),
    ...(embed.timestamp ? { timestamp: embed.timestamp } : {}),
  };
}

/** The only place where a draft becomes what Discord receives. */
export function toPayload(draft: MessageDraft, notify: Notify): MessagePayload {
  const used = new Set<string>();
  const files: (PayloadFile & { description?: string })[] = draft.attachments.map(
    ({ asset, altText, spoiler }) => {
      const name = safeName(spoiler ? { ...asset, name: `SPOILER_${asset.name}` } : asset, used);
      return { name, asset, ...(altText ? { description: altText } : {}) };
    },
  );

  const embedded = new Map<string, string>();
  const embeds = draft.embeds.map((embed) =>
    toEmbed(embed, (image) => {
      if (image.kind === 'url') return image.url;
      let name = embedded.get(image.asset.hash);
      if (!name) {
        name = safeName(image.asset, used);
        embedded.set(image.asset.hash, name);
        files.push({ name, asset: image.asset });
      }
      return `attachment://${name}`;
    }),
  );

  const approved = limitToMentioned(notify, draft.content);
  return {
    body: {
      content: draft.content,
      embeds,
      components: draft.buttonRows.map(({ buttons }) => ({
        type: ComponentType.ActionRow,
        components: buttons.map(toButton),
      })),
      attachments: files.map(({ name, description }, id) => ({
        id,
        filename: name,
        ...(description ? { description } : {}),
      })),
      // Always explicit: without this, Discord notifies everyone mentioned.
      allowed_mentions: {
        parse: approved.everyone ? (['everyone'] as never[]) : [],
        users: approved.users,
        roles: approved.roles,
      },
    },
    files: files.map(({ name, asset }) => ({ name, asset })),
  };
}
