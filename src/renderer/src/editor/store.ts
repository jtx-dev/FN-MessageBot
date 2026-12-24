import { create } from 'zustand';
import { emptyDraft, isDraftEmpty, type MessageDraft } from '../../../shared/message.ts';

const SAVE_DELAY_MS = 400;

export interface LinkedTemplate {
  id: string;
  name: string;
}

interface EditorState {
  /** Undefined until the saved draft is loaded. */
  draft: MessageDraft | undefined;
  saveFailed: boolean;
  /** The draft before the last removal, so it can be undone. */
  removed:
    { label: string; previous: MessageDraft; template: LinkedTemplate | undefined } | undefined;
  /** The template that was opened, so it can be saved again. */
  template: LinkedTemplate | undefined;
  setTemplate: (template: LinkedTemplate | undefined) => void;
  openTemplate: (template: LinkedTemplate, draft: MessageDraft) => Promise<void>;
  /** Where the message goes. Not saved, so each session starts with a deliberate choice. */
  channelId: string | undefined;
  setChannelId: (id: string) => void;
  load: () => Promise<void>;
  update: (change: (draft: MessageDraft) => MessageDraft) => void;
  remove: (label: string, change: (draft: MessageDraft) => MessageDraft) => void;
  /** Empties the message and forgets its template. */
  clear: () => void;
  undoRemoval: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useEditor = create<EditorState>((set, get) => {
  const save = async () => {
    clearTimeout(timer);
    timer = undefined;
    const { draft } = get();
    if (!draft) return;
    try {
      await window.api.saveDraft(draft);
      set({ saveFailed: false });
    } catch {
      set({ saveFailed: true });
    }
  };
  const apply = (draft: MessageDraft, removed?: EditorState['removed']) => {
    set({ draft, removed });
    clearTimeout(timer);
    timer = setTimeout(() => void save(), SAVE_DELAY_MS);
  };
  window.addEventListener('beforeunload', () => {
    if (timer !== undefined) void save();
  });

  return {
    draft: undefined,
    saveFailed: false,
    removed: undefined,
    template: undefined,
    setTemplate: (template) => {
      set({ template });
    },
    openTemplate: async (template, draft) => {
      await get().load();
      const { draft: previous, template: before } = get();
      apply(
        draft,
        previous && !isDraftEmpty(previous)
          ? { label: 'Plantilla abierta', previous, template: before }
          : undefined,
      );
      set({ template });
    },
    clear: () => {
      get().remove('Mensaje vaciado', emptyDraft);
      set({ template: undefined });
    },
    channelId: undefined,
    setChannelId: (channelId) => {
      set({ channelId });
    },
    load: async () => {
      if (get().draft) return;
      const saved = await window.api.loadDraft().catch(() => null);
      if (!get().draft) set({ draft: saved ?? emptyDraft() });
    },
    update: (change) => {
      const { draft } = get();
      if (draft) apply(change(draft));
    },
    remove: (label, change) => {
      const { draft } = get();
      if (draft) apply(change(draft), { label, previous: draft, template: get().template });
    },
    undoRemoval: () => {
      const { removed } = get();
      if (!removed) return;
      apply(removed.previous);
      set({ template: removed.template });
    },
  };
});

export function replace<T extends { id: string }>(list: T[], next: T): T[] {
  return list.map((item) => (item.id === next.id ? next : item));
}

export function without<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((item) => item.id !== id);
}

export function move<T>(list: T[], index: number, offset: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + offset, 0, item);
  return next;
}
