import { LIMITS } from '../../../shared/limits.ts';
import type { Attachment } from '../../../shared/message.ts';
import { assetUrl, FileButton, formatSize } from './files.tsx';
import { ItemActions } from './ItemActions.tsx';
import { ProblemText } from './problems.tsx';
import { move, replace, useEditor, without } from './store.ts';
import { TextField } from './TextField.tsx';

interface Props {
  attachments: Attachment[];
  error: string | undefined;
  onFiles: (files: File[]) => void;
}

export function AttachmentsEditor({ attachments, error, onFiles }: Props) {
  const update = useEditor((state) => state.update);
  const remove = useEditor((state) => state.remove);

  return (
    <section aria-labelledby="attachments" className="flex flex-col gap-3">
      <h2 id="attachments" className="font-semibold">
        Imágenes y archivos
      </h2>
      <ProblemText path="attachments" />
      {attachments.map((attachment, index) => {
        const { asset } = attachment;
        const set = (changes: Partial<Attachment>) => {
          update((draft) => ({
            ...draft,
            attachments: replace(draft.attachments, { ...attachment, ...changes }),
          }));
        };
        return (
          <div
            key={attachment.id}
            className="flex flex-col gap-3 rounded-md border border-line bg-panel p-3"
          >
            <div className="flex items-center gap-3">
              {asset.mime.startsWith('image/') && (
                <img src={assetUrl(asset)} alt="" className="size-12 rounded object-cover" />
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate">{asset.name}</p>
                <p className="text-muted">{formatSize(asset.size)}</p>
              </div>
              <ItemActions
                name={asset.name}
                index={index}
                count={attachments.length}
                onMove={(offset) => {
                  update((draft) => ({
                    ...draft,
                    attachments: move(draft.attachments, index, offset),
                  }));
                }}
                onRemove={() => {
                  remove('Archivo quitado', (draft) => ({
                    ...draft,
                    attachments: without(draft.attachments, attachment.id),
                  }));
                }}
              />
            </div>
            <TextField
              label="Texto alternativo"
              path={`attachments.${attachment.id}`}
              value={attachment.altText}
              max={LIMITS.altText}
              onChange={(altText) => {
                set({ altText });
              }}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-accent"
                checked={attachment.spoiler}
                onChange={(event) => {
                  set({ spoiler: event.target.checked });
                }}
              />
              Ocultar como spoiler
            </label>
          </div>
        );
      })}
      <div className="flex items-center gap-3">
        <FileButton label="Añadir archivos" multiple onFiles={onFiles} />
        <p className="text-sm text-muted">También puedes arrastrarlos o pegarlos con Ctrl+V.</p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
