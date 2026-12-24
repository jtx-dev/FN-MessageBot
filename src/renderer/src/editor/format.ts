import {
  EditorSelection,
  type ChangeSpec,
  type EditorState,
  type StateCommand,
  type TransactionSpec,
} from '@codemirror/state';

/** How many times `char` repeats right before (-1) or after (1) a position. */
function run(state: EditorState, pos: number, char: string, direction: -1 | 1): number {
  let count = 0;
  for (;;) {
    const at = direction < 0 ? pos - count - 1 : pos + count;
    if (at < 0 || state.sliceDoc(at, at + 1) !== char) return count;
    count++;
  }
}

function isWrapped(state: EditorState, from: number, to: number, mark: string): boolean {
  const char = mark.charAt(0);
  if (char !== '*') {
    return (
      state.sliceDoc(Math.max(0, from - mark.length), from) === mark &&
      state.sliceDoc(to, to + mark.length) === mark
    );
  }
  // One asterisk is italic, two are bold and three are both.
  const count = Math.min(run(state, from, char, -1), run(state, to, char, 1));
  return mark.length === 1 ? count % 2 === 1 : count >= 2;
}

/** True at the end of marked text, as in `**text|**`, but not before an opening mark. */
function isBeforeClosing(state: EditorState, pos: number, mark: string): boolean {
  const line = state.doc.lineAt(pos);
  let before = line.text.slice(0, pos - line.from);
  if (mark === '*') before = before.replaceAll('**', '');
  const open = before.split(mark).length % 2 === 0;
  if (!open) return false;
  if (mark.charAt(0) !== '*') return state.sliceDoc(pos, pos + mark.length) === mark;
  const count = run(state, pos, '*', 1);
  return mark === '*' ? count % 2 === 1 : count >= 2;
}

/** Adds or removes a mark such as `**` around the selection. */
export function toggleMark(mark: string): StateCommand {
  return ({ state, dispatch }) => {
    const size = mark.length;
    const spec = state.changeByRange(({ from, to }) => {
      if (isWrapped(state, from, to, mark)) {
        return {
          changes: [
            { from: from - size, to: from },
            { from: to, to: to + size },
          ],
          range: EditorSelection.range(from - size, to - size),
        };
      }
      if (from === to && isBeforeClosing(state, from, mark)) {
        return { range: EditorSelection.cursor(from + size) };
      }
      return {
        changes: [
          { from, insert: mark },
          { from: to, insert: mark },
        ],
        range: EditorSelection.range(from + size, to + size),
      };
    });
    dispatch(state.update(spec, { userEvent: 'input', scrollIntoView: true }));
    return true;
  };
}

const LINE_PREFIX = /^(#{1,3} |-# |> |[-*] |\d+\. )/;

/** Adds a prefix such as `> ` to the selected lines, replacing any other one. */
export function toggleLine(prefix: string): StateCommand {
  return ({ state, dispatch }) => {
    const changes: ChangeSpec[] = [];
    const { from, to } = state.selection.main;
    const first = state.doc.lineAt(from).number;
    const last = state.doc.lineAt(to).number;
    const lines = Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i));
    const remove = lines.every(({ text }) => text.startsWith(prefix));
    for (const line of lines) {
      const current = LINE_PREFIX.exec(line.text)?.[0] ?? '';
      changes.push({
        from: line.from,
        to: line.from + current.length,
        insert: remove ? '' : prefix,
      });
    }
    dispatch(state.update({ changes, userEvent: 'input', scrollIntoView: true }));
    return true;
  };
}

export const insertCodeBlock: StateCommand = ({ state, dispatch }) => {
  const { from, to } = state.selection.main;
  const before = from > state.doc.lineAt(from).from ? '\n```\n' : '```\n';
  const anchor = from + before.length;
  dispatch(
    state.update({
      changes: [
        { from, insert: before },
        { from: to, insert: '\n```' },
      ],
      selection: { anchor, head: anchor + to - from },
      userEvent: 'input',
      scrollIntoView: true,
    }),
  );
  return true;
};

export const insertLink: StateCommand = ({ state, dispatch }) => {
  const { from, to } = state.selection.main;
  const text = state.sliceDoc(from, to) || 'texto';
  const url = 'https://';
  const start = from + text.length + 3;
  dispatch(
    state.update({
      changes: { from, to, insert: `[${text}](${url})` },
      selection: { anchor: start, head: start + url.length },
      userEvent: 'input',
      scrollIntoView: true,
    }),
  );
  return true;
};

export function insertText(state: EditorState, text: string): TransactionSpec {
  return { ...state.replaceSelection(text), userEvent: 'input', scrollIntoView: true };
}
