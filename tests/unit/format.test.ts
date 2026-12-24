import { EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  insertCodeBlock,
  insertLink,
  toggleLine,
  toggleMark,
} from '../../src/renderer/src/editor/format.ts';

/** Square brackets with a bar mark the selection: `[|text|]`. */
function run(source: string, command: StateCommand): string {
  const anchor = source.indexOf('[|');
  const head = source.indexOf('|]') - 2;
  let state = EditorState.create({
    doc: source.replace('[|', '').replace('|]', ''),
    selection: { anchor, head },
  });
  command({
    state,
    dispatch: (transaction) => {
      state = transaction.state;
    },
  });
  const { from, to } = state.selection.main;
  return `${state.sliceDoc(0, from)}[|${state.sliceDoc(from, to)}|]${state.sliceDoc(to)}`;
}

describe('formatting', () => {
  it.each<[string, StateCommand, string]>([
    ['a [|b|] c', toggleMark('**'), 'a **[|b|]** c'],
    ['a **[|b|]** c', toggleMark('**'), 'a [|b|] c'],
    ['**[|b|]**', toggleMark('*'), '***[|b|]***'],
    ['***[|b|]***', toggleMark('*'), '**[|b|]**'],
    ['***[|b|]***', toggleMark('**'), '*[|b|]*'],
    ['[||]', toggleMark('__'), '__[||]__'],
    ['**b[||]**', toggleMark('**'), '**b**[||]'],
    ['*b[||]*', toggleMark('*'), '*b*[||]'],
    ['**b[||]**', toggleMark('*'), '**b*[||]***'],
    ['__b[||]__', toggleMark('__'), '__b__[||]'],
    ['a [||]**b**', toggleMark('**'), 'a **[||]****b**'],
    ['[|a\nb|]', toggleLine('> '), '[|> a\n> b|]'],
    ['[|> a\n> b|]', toggleLine('> '), '[|a\nb|]'],
    ['## [|a|]', toggleLine('# '), '# [|a|]'],
    ['[|x|]', insertCodeBlock, '```\n[|x|]\n```'],
    ['[|web|]', insertLink, '[web]([|https://|])'],
  ])('%j', (source, command, expected) => {
    expect(run(source, command).replace(/^> \[\|/, '[|> ')).toBe(expected);
  });
});
