import { useState } from 'react';
import type { MessageDraft } from '../../../shared/message.ts';
import { SECONDARY } from '../connection/ui.ts';
import { useEditor } from '../editor/store.ts';
import { listFolders, TemplateForm } from './TemplateForm.tsx';

/** Saves the message being edited, as a new template or over the one that was opened. */
export function SaveTemplate({ draft, empty }: { draft: MessageDraft; empty: boolean }) {
  const template = useEditor((state) => state.template);
  const setTemplate = useEditor((state) => state.setTemplate);
  const [folders, setFolders] = useState<string[]>();
  const [notice, setNotice] = useState<{ text: string; failed?: boolean; for: MessageDraft }>();

  async function overwrite(id: string, name: string) {
    try {
      await window.api.saveTemplate({ id, draft });
      setNotice({ text: `Cambios guardados en «${name}».`, for: draft });
    } catch {
      setTemplate(undefined);
      setNotice({
        text: `No se pudo guardar en «${name}». Guárdala como plantilla nueva.`,
        failed: true,
        for: draft,
      });
    }
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        {template && (
          <button
            type="button"
            className={SECONDARY}
            disabled={empty}
            onClick={() => void overwrite(template.id, template.name)}
          >
            Guardar en «{template.name}»
          </button>
        )}
        <button
          type="button"
          className={SECONDARY}
          disabled={empty}
          aria-expanded={folders !== undefined}
          onClick={() => {
            void window.api
              .listTemplates()
              .catch(() => [])
              .then((templates) => {
                setFolders(listFolders(templates));
              });
          }}
        >
          Guardar como plantilla…
        </button>
        {/* Disappears with the next edit, when it would no longer be true. */}
        {notice?.for === draft && (
          <p role="status" className={notice.failed ? 'text-danger' : 'text-muted'}>
            {notice.text}
          </p>
        )}
      </div>
      {folders && (
        <TemplateForm
          initial={{ name: '', folder: '' }}
          folders={folders}
          onCancel={() => {
            setFolders(undefined);
          }}
          onSave={async ({ name, folder }) => {
            const id = await window.api.createTemplate({ name, folder, draft });
            setTemplate({ id, name });
            setFolders(undefined);
            setNotice({ text: `Plantilla «${name}» guardada.`, for: draft });
          }}
        />
      )}
    </div>
  );
}
