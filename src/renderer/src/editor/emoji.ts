import type { EmojiSummary } from '../../../shared/discord.ts';

export interface EmojiChoice {
  /** What is written in the message. */
  value: string;
  label: string;
  imageUrl?: string;
}

interface UnicodeEmoji {
  value: string;
  label: string;
  search: string;
}

/** Ignores accents and case, so "corazon" finds "corazón". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

let unicode: Promise<UnicodeEmoji[]> | undefined;

function loadUnicode(): Promise<UnicodeEmoji[]> {
  unicode ??= import('emojibase-data/es/compact.json').then(({ default: data }) =>
    data
      .filter(({ group }) => group !== undefined)
      .map(({ unicode: value, label, tags }) => ({
        value,
        label,
        search: normalize([label, ...(tags ?? [])].join(' ')),
      })),
  );
  return unicode;
}

export const emojiImageUrl = (id: string, animated: boolean) =>
  `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'webp'}?size=48`;

export async function searchEmojis(
  query: string,
  custom: EmojiSummary[],
  limit: number,
): Promise<EmojiChoice[]> {
  const wanted = normalize(query.trim());
  const fromServer = custom
    .filter(({ name }) => normalize(name).includes(wanted))
    .map(({ id, name, animated }) => ({
      value: `<${animated ? 'a' : ''}:${name}:${id}>`,
      label: name,
      imageUrl: emojiImageUrl(id, animated),
    }));
  const words = (search: string) => search.split(/\s+/).some((word) => word.startsWith(wanted));
  const standard = (await loadUnicode()).filter(({ search }) => words(search));
  return [...fromServer, ...standard.map(({ value, label }) => ({ value, label }))].slice(0, limit);
}
