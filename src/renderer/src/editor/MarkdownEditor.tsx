import { startCompletion } from '@codemirror/autocomplete';
import type { StateCommand } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useDirectory } from '../server/directory.ts';
import { createExtensions, updateDirectory } from './codemirror.ts';
import { EmojiPicker } from './EmojiPicker.tsx';
import { insertCodeBlock, insertLink, insertText, toggleLine, toggleMark } from './format.ts';
import { Counter, ProblemText } from './problems.tsx';
import { TimestampPicker } from './TimestampPicker.tsx';

interface Tool {
  name: string;
  face: string;
  className?: string;
  command: StateCommand;
}

const TOOLS: Tool[] = [
  { name: 'Negrita (Ctrl+B)', face: 'B', className: 'font-bold', command: toggleMark('**') },
  { name: 'Cursiva (Ctrl+I)', face: 'I', className: 'italic', command: toggleMark('*') },
  { name: 'Subrayado (Ctrl+U)', face: 'U', className: 'underline', command: toggleMark('__') },
  {
    name: 'Tachado (Ctrl+Mayús+X)',
    face: 'S',
    className: 'line-through',
    command: toggleMark('~~'),
  },
  { name: 'Spoiler', face: '||', command: toggleMark('||') },
  { name: 'Título grande', face: 'H1', command: toggleLine('# ') },
  { name: 'Título mediano', face: 'H2', command: toggleLine('## ') },
  { name: 'Título pequeño', face: 'H3', command: toggleLine('### ') },
  { name: 'Texto pequeño', face: 'x₂', command: toggleLine('-# ') },
  { name: 'Cita', face: '❝', command: toggleLine('> ') },
  { name: 'Lista', face: '•', command: toggleLine('- ') },
  { name: 'Lista numerada', face: '1.', command: toggleLine('1. ') },
  { name: 'Código', face: '<>', command: toggleMark('`') },
  { name: 'Bloque de código', face: '{ }', command: insertCodeBlock },
  { name: 'Enlace (Ctrl+K)', face: '🔗', command: insertLink },
];

const TOOL =
  'h-8 min-w-8 rounded px-2 text-sm text-muted hover:bg-canvas hover:text-ink aria-expanded:bg-canvas aria-expanded:text-accent';

interface Props {
  label: string;
  path: string;
  value: string;
  max: number;
  placeholder?: string;
  tall?: boolean;
  onChange: (value: string) => void;
}

export function MarkdownEditor({ label, path, value, max, placeholder, tall, onChange }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const [panel, setPanel] = useState<'emoji' | 'date'>();
  const directory = useDirectory();
  const change = useEffectEvent(onChange);
  const initial = useEffectEvent(() => ({ doc: value, directory, hint: placeholder ?? '' }));

  useEffect(() => {
    if (!host.current) return;
    const { doc, directory: current, hint } = initial();
    const editor = new EditorView({
      parent: host.current,
      doc,
      extensions: createExtensions({
        label,
        placeholder: hint,
        directory: current,
        onChange: (next) => {
          change(next);
        },
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, [label]);

  useEffect(() => {
    view.current?.dispatch(updateDirectory(directory));
  }, [directory]);

  // Only differs when the draft changes from outside, for example when undoing a removal.
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== value) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    }
  }, [value]);

  const insert = (text: string) => {
    const editor = view.current;
    if (!editor) return;
    editor.dispatch(insertText(editor.state, text));
    editor.focus();
  };
  const toggle = (name: 'emoji' | 'date') => {
    setPanel((current) => (current === name ? undefined : name));
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <Counter length={value.length} max={max} />
      </div>
      <div className="rounded-md border border-line focus-within:border-accent">
        <div
          role="toolbar"
          aria-label={`Formato de ${label}`}
          className="flex flex-wrap gap-0.5 border-b border-line bg-panel p-1"
        >
          {TOOLS.map(({ name, face, className, command }) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              className={`${TOOL} ${className ?? ''}`}
              onClick={() => {
                if (view.current) command(view.current);
                view.current?.focus();
              }}
            >
              {face}
            </button>
          ))}
          <button
            type="button"
            title="Mencionar"
            aria-label="Mencionar"
            className={TOOL}
            onClick={() => {
              const editor = view.current;
              if (!editor) return;
              const { from } = editor.state.selection.main;
              const spaced = from === 0 || /\s/.test(editor.state.sliceDoc(from - 1, from));
              insert(spaced ? '@' : ' @');
              startCompletion(editor);
            }}
          >
            @
          </button>
          <button
            type="button"
            title="Emoji"
            aria-label="Emoji"
            aria-expanded={panel === 'emoji'}
            className={TOOL}
            onClick={() => {
              toggle('emoji');
            }}
          >
            😀
          </button>
          <button
            type="button"
            title="Fecha y hora"
            aria-label="Fecha y hora"
            aria-expanded={panel === 'date'}
            className={TOOL}
            onClick={() => {
              toggle('date');
            }}
          >
            🕒
          </button>
        </div>
        <div ref={host} className={tall ? 'md-editor md-tall' : 'md-editor'} />
      </div>
      {panel === 'emoji' && <EmojiPicker onPick={insert} />}
      {panel === 'date' && (
        <TimestampPicker
          onPick={(text) => {
            insert(text);
            setPanel(undefined);
          }}
        />
      )}
      <ProblemText path={path} />
    </div>
  );
}
