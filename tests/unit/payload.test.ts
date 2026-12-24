import { describe, expect, it } from 'vitest';
import { toPayload } from '../../src/main/discord/payload.ts';
import { findMentions, NOBODY } from '../../src/shared/mentions.ts';
import {
  emptyDraft,
  newAttachment,
  newButton,
  newEmbed,
  newField,
  type Asset,
  type MessageDraft,
} from '../../src/shared/message.ts';

const draft = (changes: Partial<MessageDraft>): MessageDraft => ({ ...emptyDraft(), ...changes });
const file = (name: string, hash: string, mime = 'image/png'): Asset => ({
  name,
  hash: hash.repeat(64),
  size: 1,
  mime,
});
const A = '123456789012345671';
const B = '123456789012345672';

describe('allowed_mentions', () => {
  const content = `<@${A}> <@&${B}> @everyone \`<@${B}>\``;
  const everything = { users: [A, B], roles: [A, B], everyone: true };

  it('notifies nobody unless it was approved', () => {
    expect(toPayload(draft({ content }), NOBODY).body.allowed_mentions).toEqual({
      parse: [],
      users: [],
      roles: [],
    });
  });

  it('only notifies what is approved and also present in the text', () => {
    expect(toPayload(draft({ content }), everything).body.allowed_mentions).toEqual({
      parse: ['everyone'],
      users: [A],
      roles: [B],
    });
  });

  it('ignores an approved @everyone that is no longer in the text', () => {
    const { body } = toPayload(draft({ content: 'Hola' }), everything);
    expect(body.allowed_mentions).toEqual({ parse: [], users: [], roles: [] });
  });

  it('never takes mentions from the embeds', () => {
    const embeds = [{ ...newEmbed(), description: content }];
    const { body } = toPayload(draft({ content: 'Hola', embeds }), everything);
    expect(body.allowed_mentions).toEqual({ parse: [], users: [], roles: [] });
  });

  it('lists each mention once', () => {
    expect(findMentions(`<@${A}> <@!${A}> **@here** @here`)).toEqual({
      users: [A],
      roles: [],
      broadcasts: ['here'],
    });
  });
});

describe('toPayload', () => {
  it('converts a complete message', () => {
    const icon = { kind: 'url' as const, url: 'https://a.com/i.png' };
    const { body } = toPayload(
      draft({
        content: '**Hola**',
        embeds: [
          {
            ...newEmbed(),
            color: 0,
            title: 'T',
            url: 'https://a.com',
            description: 'D',
            author: { name: 'A', url: 'https://a.com/a', icon },
            footer: { text: 'P', icon },
            fields: [{ ...newField(), name: 'n', value: 'v', inline: true }],
            thumbnail: icon,
            timestamp: '2026-01-01T00:00:00.000Z',
          },
          { ...newEmbed(), color: null, description: 'Solo texto' },
        ],
        buttonRows: [
          {
            id: 'r',
            buttons: [
              { ...newButton(), label: 'Web', emoji: '🏆', url: 'https://a.com' },
              { ...newButton(), emoji: `<a:gg:${A}>`, url: 'https://b.com' },
            ],
          },
        ],
      }),
      NOBODY,
    );
    expect(body.content).toBe('**Hola**');
    expect(body.embeds).toEqual([
      {
        color: 0,
        title: 'T',
        url: 'https://a.com',
        description: 'D',
        author: { name: 'A', url: 'https://a.com/a', icon_url: icon.url },
        footer: { text: 'P', icon_url: icon.url },
        fields: [{ name: 'n', value: 'v', inline: true }],
        thumbnail: { url: icon.url },
        timestamp: '2026-01-01T00:00:00.000Z',
      },
      { description: 'Solo texto', fields: [] },
    ]);
    expect(body.components).toEqual([
      {
        type: 1,
        components: [
          { type: 2, style: 5, label: 'Web', emoji: { name: '🏆' }, url: 'https://a.com' },
          { type: 2, style: 5, emoji: { name: 'gg', id: A, animated: true }, url: 'https://b.com' },
        ],
      },
    ]);
  });

  it('gives files safe, unique names and links them to the embeds', () => {
    const shared = { kind: 'file' as const, asset: file('Año nuevo!.PNG', 'b') };
    const { body, files } = toPayload(
      draft({
        attachments: [
          { ...newAttachment(file('año_nuevo_.png', 'a')), altText: 'Cartel' },
          { ...newAttachment(file('final.png', 'c')), spoiler: true },
          newAttachment(file('../reglas.txt', 'd', 'application/octet-stream')),
        ],
        embeds: [
          { ...newEmbed(), image: shared },
          { ...newEmbed(), thumbnail: shared, image: { kind: 'file', asset: file('sin', 'e') } },
        ],
      }),
      NOBODY,
    );
    expect(files.map(({ name }) => name)).toEqual([
      'ano_nuevo_.png',
      'SPOILER_final.png',
      'reglas.txt',
      'Ano_nuevo_-2.png',
      'sin.png',
    ]);
    expect(body.attachments).toEqual([
      { id: 0, filename: 'ano_nuevo_.png', description: 'Cartel' },
      { id: 1, filename: 'SPOILER_final.png' },
      { id: 2, filename: 'reglas.txt' },
      { id: 3, filename: 'Ano_nuevo_-2.png' },
      { id: 4, filename: 'sin.png' },
    ]);
    expect(body.embeds?.[0]?.image?.url).toBe('attachment://Ano_nuevo_-2.png');
    expect(body.embeds?.[1]?.thumbnail?.url).toBe('attachment://Ano_nuevo_-2.png');
    expect(body.embeds?.[1]?.image?.url).toBe('attachment://sin.png');
  });
});
