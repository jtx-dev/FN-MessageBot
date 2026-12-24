import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/shared/limits.ts';
import {
  emptyDraft,
  newAttachment,
  newButton,
  newEmbed,
  newField,
  type Asset,
  type Embed,
  type MessageDraft,
} from '../../src/shared/message.ts';
import { findProblems } from '../../src/shared/validation.ts';

const x = (length: number) => 'x'.repeat(length);
const draft = (changes: Partial<MessageDraft>): MessageDraft => ({ ...emptyDraft(), ...changes });
const embed = (changes: Partial<Embed>): Embed => ({ ...newEmbed(), title: 'T', ...changes });
const withEmbed = (changes: Partial<Embed>) => draft({ embeds: [embed(changes)] });
const field = (name: string, value: string) => ({ ...newField(), name, value });
const button = (label: string, url = 'https://a.com') => ({ ...newButton(), label, url });
const withButton = (item: ReturnType<typeof button>) =>
  draft({ buttonRows: [{ id: 'r', buttons: [item] }] });
const file = (size: number, hash = 'a', mime = 'image/png'): Asset => ({
  hash: hash.repeat(64),
  name: 'a.png',
  size,
  mime,
});
const url = (length: number) => `https://a.com/${x(length - 14)}`;

describe('limits', () => {
  it.each<[string, (length: number) => MessageDraft, number]>([
    ['content', (n) => draft({ content: x(n) }), LIMITS.content],
    ['title', (n) => withEmbed({ title: x(n) }), LIMITS.title],
    ['description', (n) => withEmbed({ description: x(n) }), LIMITS.description],
    ['author', (n) => withEmbed({ author: { name: x(n), url: '', icon: null } }), LIMITS.author],
    ['footer', (n) => withEmbed({ footer: { text: x(n), icon: null } }), LIMITS.footer],
    ['field name', (n) => withEmbed({ fields: [field(x(n), 'v')] }), LIMITS.fieldName],
    ['field value', (n) => withEmbed({ fields: [field('n', x(n))] }), LIMITS.fieldValue],
    [
      'fields',
      (n) => withEmbed({ fields: Array.from({ length: n }, () => field('n', 'v')) }),
      LIMITS.fields,
    ],
    ['embeds', (n) => draft({ embeds: Array.from({ length: n }, () => embed({})) }), LIMITS.embeds],
    [
      'all embeds together',
      (n) =>
        draft({
          embeds: [
            embed({ title: '', description: x(3000) }),
            embed({ title: '', description: x(n - 3000) }),
          ],
        }),
      LIMITS.embedsTotal,
    ],
    ['button label', (n) => withButton(button(x(n))), LIMITS.buttonLabel],
    ['button url', (n) => withButton(button('B', url(n))), LIMITS.buttonUrl],
    [
      'buttons per row',
      (n) =>
        draft({ buttonRows: [{ id: 'r', buttons: Array.from({ length: n }, () => button('B')) }] }),
      LIMITS.buttonsPerRow,
    ],
    [
      'button rows',
      (n) =>
        draft({
          buttonRows: Array.from({ length: n }, () => ({ id: 'r', buttons: [button('B')] })),
        }),
      LIMITS.buttonRows,
    ],
    [
      'files',
      (n) => draft({ attachments: Array.from({ length: n }, () => newAttachment(file(1))) }),
      LIMITS.files,
    ],
    ['request size', (n) => draft({ attachments: [newAttachment(file(n))] }), LIMITS.requestBytes],
  ])('%s: accepts the limit and rejects one more', (_name, create, max) => {
    expect(findProblems(create(max))).toEqual([]);
    expect(findProblems(create(max + 1))).toHaveLength(1);
  });
});

describe('content rules', () => {
  it.each<[string, MessageDraft]>([
    ['an empty embed', withEmbed({ title: '' })],
    [
      'a title link without title',
      withEmbed({ title: '', description: 'd', url: 'https://a.com' }),
    ],
    [
      'an author icon without name',
      withEmbed({
        author: { name: '', url: '', icon: { kind: 'url', url: 'https://a.com/a.png' } },
      }),
    ],
    [
      'a footer icon without text',
      withEmbed({ footer: { text: '', icon: { kind: 'url', url: 'https://a.com/a.png' } } }),
    ],
    ['an insecure image', withEmbed({ image: { kind: 'url', url: 'http://a.com/a.png' } })],
    [
      'a file that is not an image',
      withEmbed({ image: { kind: 'file', asset: file(1, 'a', 'application/octet-stream') } }),
    ],
    ['a field without value', withEmbed({ fields: [field('n', ' ')] })],
    ['a button without link', withButton(button('B', ''))],
    ['a button with a script', withButton(button('B', 'javascript:alert(1)'))],
    ['a button without label or emoji', withButton(button(''))],
  ])('rejects %s', (_name, value) => {
    expect(findProblems(value)).toHaveLength(1);
  });

  it('counts an image shared by several embeds once', () => {
    const image = { kind: 'file' as const, asset: file(LIMITS.fileBytes) };
    expect(
      findProblems(draft({ embeds: [embed({ image }), embed({ thumbnail: image })] })),
    ).toEqual([]);
  });
});
