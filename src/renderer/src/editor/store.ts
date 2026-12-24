import { create } from 'zustand';
import { emptyDraft, type MessageDraft } from '../../../shared/message.ts';

const SAVE_DELAY_MS = 400;

interface EditorState {
  /** Undefined until the saved draft is loaded. */
  draft: MessageDraft | undefined;
  saveFailed: boolean;
  /** The draft before the last removal, so it can be undone. */
  removed: { label: string; previous: MessageDraft } | undefined;
  /** Where the message goes. Not saved, so each session starts with a deliberate choice. */
  channelId: string | undefined;
  setChannelId: (id: string) => void;
  load: () => Promise<void>;
  update: (change: (draft: MessageDraft) => MessageDraft) => void;
  remove: (label: string, change: (draft: MessageDraft) => MessageDraft) => void;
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
      if (draft) apply(change(draft), { label, previous: draft });
    },
    undoRemoval: () => {
      const { removed } = get();
      if (removed) apply(removed.previous);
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
