/** Every node keeps its position in the source, so the editor and the preview share one parser. */
interface Position {
  from: number;
  to: number;
}

export type StyleType = 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler';

export type Inline = Position &
  (
    | { type: 'text'; text: string }
    | { type: StyleType; children: Inline[] }
    | { type: 'code'; text: string }
    | { type: 'link'; url: string; children: Inline[] }
    | { type: 'mention'; kind: 'user' | 'role' | 'channel'; id: string }
    | { type: 'broadcast'; name: 'everyone' | 'here' }
    | { type: 'emoji'; name: string; id: string; animated: boolean }
    | { type: 'timestamp'; unix: number; style: string }
  );

export type Block = Position &
  (
    | { type: 'paragraph'; children: Inline[] }
    | { type: 'heading'; level: 1 | 2 | 3; children: Inline[] }
    | { type: 'subtext'; children: Inline[] }
    | { type: 'item'; depth: number; marker: string; children: Inline[] }
    | { type: 'quote'; blocks: Block[] }
    | { type: 'code'; language: string; text: string }
  );

const STYLES: { type: StyleType; open: number; pattern: RegExp }[] = [
  { type: 'bold', open: 2, pattern: /\*\*((?:\\[\s\S]|[^\\])+?)\*\*(?!\*)/y },
  { type: 'underline', open: 2, pattern: /__((?:\\[\s\S]|[^\\])+?)__(?!_)/y },
  { type: 'strike', open: 2, pattern: /~~((?:\\[\s\S]|[^\\])+?)~~/y },
  { type: 'spoiler', open: 2, pattern: /\|\|((?:\\[\s\S]|[^\\])+?)\|\|/y },
  { type: 'italic', open: 1, pattern: /\*(?=\S)((?:\*\*|\\[\s\S]|[^*\\])+?)\*(?!\*)/y },
  { type: 'italic', open: 1, pattern: /(?<!\w)_((?:__|\\[\s\S]|[^_\\])+?)_(?!\w)/y },
];
const ESCAPE = /\\([^\w\s])/y;
const CODE = /(`+)(?!`)([\s\S]*?[^`])\1(?!`)/y;
const MASKED_LINK = /\[((?:\\[\s\S]|[^[\]\\])+)\]\(<?(https?:\/\/[^\s<>)]+)>?\)/y;
const QUIET_LINK = /<(https?:\/\/[^\s<>]+)>/y;
const BARE_LINK = /(?<!\w)https?:\/\/[^\s<]*[^\s<.,:;"'\])*_~|]/y;
const MENTION = /<(@!?|@&|#)(\d{17,20})>/y;
const EMOJI = /<(a?):(\w{2,32}):(\d{17,20})>/y;
const TIMESTAMP = /<t:(-?\d{1,13})(?::([tTdDfFsSR]))?>/y;
const BROADCAST = /@(everyone|here)\b/y;
const SPECIAL = /[\\`*_~|[<h@]/;

export function parseInline(source: string, base = 0): Inline[] {
  const nodes: Inline[] = [];
  let pos = 0;

  const match = (pattern: RegExp) => {
    pattern.lastIndex = pos;
    return pattern.exec(source);
  };
  const push = (length: number, node: (at: Position) => Inline) => {
    nodes.push(node({ from: base + pos, to: base + pos + length }));
    pos += length;
  };
  const pushText = (text: string, length: number) => {
    const last = nodes.at(-1);
    if (last?.type === 'text') {
      last.text += text;
      last.to += length;
      pos += length;
    } else push(length, (at) => ({ ...at, type: 'text', text }));
  };

  const special = (): boolean => {
    let found = match(ESCAPE);
    if (found) {
      pushText(found[1] ?? '', found[0].length);
      return true;
    }
    found = match(CODE);
    if (found) {
      const text = found[2] ?? '';
      push(found[0].length, (at) => ({ ...at, type: 'code', text }));
      return true;
    }
    for (const { type, open, pattern } of STYLES) {
      found = match(pattern);
      if (!found) continue;
      const children = parseInline(found[1] ?? '', base + pos + open);
      push(found[0].length, (at) => ({ ...at, type, children }));
      return true;
    }
    found = match(MASKED_LINK);
    if (found) {
      const url = found[2] ?? '';
      const children = parseInline(found[1] ?? '', base + pos + 1);
      push(found[0].length, (at) => ({ ...at, type: 'link', url, children }));
      return true;
    }
    found = match(QUIET_LINK) ?? match(BARE_LINK);
    if (found) {
      const url = found[1] ?? found[0];
      push(found[0].length, (at) => ({
        ...at,
        type: 'link',
        url,
        children: [{ ...at, type: 'text', text: url }],
      }));
      return true;
    }
    found = match(MENTION);
    if (found) {
      const kind = found[1] === '#' ? 'channel' : found[1] === '@&' ? 'role' : 'user';
      const id = found[2] ?? '';
      push(found[0].length, (at) => ({ ...at, type: 'mention', kind, id }));
      return true;
    }
    found = match(EMOJI);
    if (found) {
      const [, animated, name = '', id = ''] = found;
      push(found[0].length, (at) => ({
        ...at,
        type: 'emoji',
        name,
        id,
        animated: animated === 'a',
      }));
      return true;
    }
    found = match(TIMESTAMP);
    if (found) {
      const [, unix, style = 'f'] = found;
      push(found[0].length, (at) => ({ ...at, type: 'timestamp', unix: Number(unix), style }));
      return true;
    }
    found = match(BROADCAST);
    if (found) {
      const name = found[1] === 'here' ? 'here' : 'everyone';
      push(found[0].length, (at) => ({ ...at, type: 'broadcast', name }));
      return true;
    }
    return false;
  };

  while (pos < source.length) {
    const next = source.slice(pos).search(SPECIAL);
    if (next !== 0)
      pushText(
        source.slice(pos, next < 0 ? undefined : pos + next),
        next < 0 ? source.length - pos : next,
      );
    else if (!special()) pushText(source.charAt(pos), 1);
  }
  return nodes;
}

const FENCE = /```(?:([\w+\-.#]+)\n)?\n*([\s\S]*?[^\s`][\s\S]*?)\n*```/g;

/** Discord does not nest quotes, which also keeps the recursion bounded. */
export function parseBlocks(source: string, base = 0, inQuote = false): Block[] {
  const blocks: Block[] = [];
  let end = 0;
  for (const found of source.matchAll(FENCE)) {
    parseLines(source.slice(end, found.index).replace(/\n$/, ''), base + end, blocks, inQuote);
    end = found.index + found[0].length;
    blocks.push({
      type: 'code',
      language: found[1] ?? '',
      text: found[2] ?? '',
      from: base + found.index,
      to: base + end,
    });
    if (source[end] === '\n') end++;
  }
  parseLines(source.slice(end), base + end, blocks, inQuote);
  return blocks;
}

function parseLines(source: string, base: number, blocks: Block[], inQuote: boolean): void {
  if (!source) return;
  let paragraph: { from: number; text: string } | undefined;
  const flush = () => {
    if (!paragraph) return;
    const { from, text } = paragraph;
    blocks.push({
      type: 'paragraph',
      children: parseInline(text, from),
      from,
      to: from + text.length,
    });
    paragraph = undefined;
  };

  let offset = 0;
  for (const line of source.split('\n')) {
    const from = base + offset;
    const at = { from, to: from + line.length };
    const inline = (text: string) => parseInline(text, at.to - text.length);

    if (!inQuote && line.startsWith('>>> ')) {
      flush();
      const rest = source.slice(offset + 4);
      blocks.push({
        type: 'quote',
        blocks: parseBlocks(rest, from + 4, true),
        from,
        to: base + source.length,
      });
      return;
    }
    const heading = /^(#{1,3}) +(\S.*)$/.exec(line);
    const subtext = /^-# +(\S.*)$/.exec(line);
    const item = /^( *)([-*]|\d{1,9}\.) +(\S.*)$/.exec(line);
    if (!inQuote && line.startsWith('> ')) {
      flush();
      const inner = parseBlocks(line.slice(2), from + 2, true);
      const last = blocks.at(-1);
      if (last?.type === 'quote' && last.to === from - 1) {
        last.blocks.push(...inner);
        last.to = at.to;
      } else blocks.push({ ...at, type: 'quote', blocks: inner });
    } else if (heading) {
      flush();
      const level = heading[1]?.length as 1 | 2 | 3;
      blocks.push({ ...at, type: 'heading', level, children: inline(heading[2] ?? '') });
    } else if (subtext) {
      flush();
      blocks.push({ ...at, type: 'subtext', children: inline(subtext[1] ?? '') });
    } else if (item) {
      flush();
      const marker = /\d/.test(item[2] ?? '') ? (item[2] ?? '') : '•';
      const depth = Math.min(Math.ceil((item[1]?.length ?? 0) / 2), 10);
      blocks.push({ ...at, type: 'item', depth, marker, children: inline(item[3] ?? '') });
    } else if (paragraph) paragraph.text += `\n${line}`;
    else paragraph = { from, text: line };
    offset += line.length + 1;
  }
  flush();
}

/** Calls `visit` for every inline node, including nested ones. */
export function walkInline(
  nodes: readonly (Block | Inline)[],
  visit: (node: Inline) => void,
): void {
  for (const node of nodes) {
    if (node.type === 'quote') walkInline(node.blocks, visit);
    else if ('children' in node) {
      if (!isBlock(node)) visit(node);
      walkInline(node.children, visit);
    } else if (!('language' in node)) visit(node);
  }
}

function isBlock(node: Block | Inline): node is Block {
  return ['paragraph', 'heading', 'subtext', 'item', 'quote'].includes(node.type);
}
