import { autocompletion } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { Compartment, Facet, type Extension, type Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  keymap,
  placeholder,
  tooltips,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { parseBlocks, walkInline, type Block, type Inline } from '../../../shared/markdown.ts';
import { readableLabel, type Directory } from '../server/directory.ts';
import { completeFrom } from './completions.ts';
import { insertLink, toggleMark } from './format.ts';

class LabelWidget extends WidgetType {
  readonly text: string;

  constructor(text: string) {
    super();
    this.text = text;
  }

  override eq(other: LabelWidget): boolean {
    return other.text === this.text;
  }

  override toDOM(): HTMLElement {
    const element = document.createElement('span');
    element.className = 'md-label';
    element.textContent = this.text;
    return element;
  }
}

const directoryFacet = Facet.define<Directory, Directory | undefined>({
  combine: (values) => values[0],
});

function buildDecorations(view: EditorView): DecorationSet {
  const directory = view.state.facet(directoryFacet);
  const ranges: Range<Decoration>[] = [];
  const mark = (node: Block | Inline) => {
    if (node.to > node.from) {
      ranges.push(Decoration.mark({ class: `md-${node.type}` }).range(node.from, node.to));
    }
  };
  const blocks = parseBlocks(view.state.doc.toString());
  for (const block of blocks) if (block.type !== 'paragraph') mark(block);
  walkInline(blocks, (node) => {
    const label = directory ? readableLabel(node, directory) : null;
    if (label !== null) {
      ranges.push(Decoration.replace({ widget: new LabelWidget(label) }).range(node.from, node.to));
      if (node.type === 'mention' && node.kind === 'user') directory?.requestMember(node.id);
    } else if (node.type !== 'text') mark(node);
  });
  return Decoration.set(ranges, true);
}

/** Styles the Markdown while keeping it visible, and shows mentions by name. */
const highlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      const changed =
        update.startState.facet(directoryFacet) !== update.state.facet(directoryFacet);
      if (update.docChanged || changed) this.decorations = buildDecorations(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const atomicLabels = EditorView.atomicRanges.of(
  (view) =>
    view.plugin(highlighter)?.decorations.update({
      filter: (_from, _to, { spec }) => (spec as { widget?: unknown }).widget !== undefined,
    }) ?? Decoration.none,
);

const directoryCompartment = new Compartment();

export const updateDirectory = (directory: Directory) => ({
  effects: directoryCompartment.reconfigure(directoryFacet.of(directory)),
});

interface Options {
  label: string;
  placeholder: string;
  directory: Directory;
  onChange: (value: string) => void;
}

export function createExtensions({
  label,
  placeholder: hint,
  directory,
  onChange,
}: Options): Extension {
  const nonce = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content ?? '';
  return [
    EditorView.cspNonce.of(nonce),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'true', lang: 'es' }),
    history(),
    placeholder(hint),
    directoryCompartment.of(directoryFacet.of(directory)),
    highlighter,
    atomicLabels,
    tooltips({ position: 'fixed', parent: document.body }),
    keymap.of([
      { key: 'Mod-b', run: toggleMark('**') },
      { key: 'Mod-i', run: toggleMark('*') },
      { key: 'Mod-u', run: toggleMark('__') },
      { key: 'Mod-Shift-x', run: toggleMark('~~') },
      { key: 'Mod-k', run: insertLink },
      ...historyKeymap,
      ...defaultKeymap,
    ]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onChange(update.state.doc.toString());
    }),
    completionFor(),
  ];
}

function completionFor(): Extension {
  let current: Directory | undefined;
  return [
    ViewPlugin.define((view) => {
      current = view.state.facet(directoryFacet);
      return {
        update: ({ state }) => {
          current = state.facet(directoryFacet);
        },
      };
    }),
    autocompletion({
      icons: false,
      override: [(context) => (current ? completeFrom(() => current as Directory)(context) : null)],
    }),
  ];
}
