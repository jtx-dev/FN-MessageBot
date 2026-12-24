import { describe, expect, it } from 'vitest';
import {
  parseBlocks,
  parseInline,
  walkInline,
  type Block,
  type Inline,
} from '../../src/shared/markdown.ts';

/** Compact form of the tree, to keep the expectations readable. */
function show(nodes: readonly (Block | Inline)[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'code') return `code(${node.text})`;
      if (node.type === 'quote') return `quote(${show(node.blocks)})`;
      if (node.type === 'mention') return `${node.kind}(${node.id})`;
      if (node.type === 'broadcast') return `all(${node.name})`;
      if (node.type === 'emoji') return `emoji(${node.name})`;
      if (node.type === 'timestamp') return `time(${String(node.unix)},${node.style})`;
      if (node.type === 'link') return `link(${node.url},${show(node.children)})`;
      if (node.type === 'heading') return `h${String(node.level)}(${show(node.children)})`;
      if (node.type === 'item')
        return `item${String(node.depth)}(${node.marker} ${show(node.children)})`;
      return `${node.type}(${show(node.children)})`;
    })
    .join('');
}

const ID = '123456789012345678';

describe('parseInline', () => {
  it.each([
    [
      '**a** *b* _c_ __d__ ~~e~~ ||f||',
      'bold(a) italic(b) italic(c) underline(d) strike(e) spoiler(f)',
    ],
    ['***a***', 'bold(italic(a))'],
    ['__**a** b__', 'underline(bold(a) b)'],
    ['snake_case_name', 'snake_case_name'],
    ['\\*a\\*', '*a*'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['**a', '**a'],
    ['`**a**` ``b`c``', 'code(**a**) code(b`c)'],
    [`<@${ID}> <@!${ID}> <@&${ID}> <#${ID}>`, `user(${ID}) user(${ID}) role(${ID}) channel(${ID})`],
    ['@everyone @here', 'all(everyone) all(here)'],
    [`<:tft:${ID}><a:gg:${ID}>`, 'emoji(tft)emoji(gg)'],
    ['<t:1700000000:R> <t:1700000000>', 'time(1700000000,R) time(1700000000,f)'],
    ['[web](https://a.com/x)', 'link(https://a.com/x,web)'],
    ['[mal](javascript:alert(1))', '[mal](javascript:alert(1))'],
    ['ver https://a.com/x.', 'ver link(https://a.com/x,https://a.com/x).'],
    ['<https://a.com>', 'link(https://a.com,https://a.com)'],
  ])('%s', (source, expected) => {
    expect(show(parseInline(source))).toBe(expected);
  });
});

describe('parseBlocks', () => {
  it.each([
    ['# A\n## B\n### C\n#### D', 'h1(A)h2(B)h3(C)paragraph(#### D)'],
    ['-# nota\ntexto', 'subtext(nota)paragraph(texto)'],
    ['a\n\nb', 'paragraph(a\n\nb)'],
    ['- a\n  - b\n1. c', 'item0(• a)item1(• b)item0(1. c)'],
    ['> a\n> b\nc', 'quote(paragraph(a)paragraph(b))paragraph(c)'],
    ['>>> a\nb', 'quote(paragraph(a\nb))'],
    ['x\n```js\nlet a = **1**;\n```\ny', 'paragraph(x)code(let a = **1**;)paragraph(y)'],
  ])('%s', (source, expected) => {
    expect(show(parseBlocks(source))).toBe(expected);
  });

  it('keeps the position of every node', () => {
    const source = `# Hola **<@${ID}>**\n> _cita_\n\n\`x\` <#${ID}> fin`;
    const seen: string[] = [];
    walkInline(parseBlocks(source), (node) => {
      if (node.type !== 'text') seen.push(source.slice(node.from, node.to));
    });
    expect(seen).toEqual([`**<@${ID}>**`, `<@${ID}>`, '_cita_', '`x`', `<#${ID}>`]);
  });

  it.each(['*', '_', '**a', '||', '`', '[', '> ', '<', '```'])(
    'stays fast with long repetitions of %s',
    (piece) => {
      const start = performance.now();
      parseBlocks(piece.repeat(Math.floor(4096 / piece.length)));
      expect(performance.now() - start).toBeLessThan(1000);
    },
  );
});
