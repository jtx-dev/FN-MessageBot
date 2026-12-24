import { useEffect, useMemo, useState } from 'react';
import type { Destination, GuildCatalog } from '../../../shared/discord.ts';
import { LIMITS } from '../../../shared/limits.ts';
import { embedLength, isDraftEmpty, newAttachment, newEmbed } from '../../../shared/message.ts';
import { findProblems } from '../../../shared/validation.ts';
import { SECONDARY } from '../connection/ui.ts';
import { AttachmentsEditor } from '../editor/AttachmentsEditor.tsx';
import { ButtonsEditor } from '../editor/ButtonsEditor.tsx';
import { EmbedEditor } from '../editor/EmbedEditor.tsx';
import { importFile } from '../editor/files.tsx';
import { MarkdownEditor } from '../editor/MarkdownEditor.tsx';
import { Counter, ProblemsContext, ProblemText } from '../editor/problems.tsx';
import { useEditor } from '../editor/store.ts';
import { MessagePreview } from '../preview/MessagePreview.tsx';
import { SendPanel } from '../sending/SendPanel.tsx';
import { SaveTemplate } from '../templates/SaveTemplate.tsx';
import { DirectoryContext, useServerDirectory } from '../server/directory.ts';

interface Props {
  /** Null only if the settings were lost while the bot is offline. */
  destination: Destination | null;
  connected: boolean;
  catalog: GuildCatalog | null;
  botName: string;
}

export function EditorView({ destination, connected, catalog, botName }: Props) {
  const { draft, saveFailed, removed, load, update, clear, undoRemoval } = useEditor();
  const directory = useServerDirectory(destination?.guildId ?? '', catalog);
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light'>('dark');
  const [fileError, setFileError] = useState<string>();
  const problems = useMemo(() => (draft ? findProblems(draft) : []), [draft]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!draft) return <p className="p-8 text-muted">Cargando el borrador…</p>;

  async function attach(files: File[]) {
    const errors: string[] = [];
    for (const file of files) {
      try {
        const asset = await importFile(file);
        update((current) => ({
          ...current,
          attachments: [...current.attachments, newAttachment(asset)],
        }));
      } catch (cause) {
        errors.push(cause instanceof Error ? cause.message : 'No se pudo añadir el archivo.');
      }
    }
    setFileError(errors.join(' ') || undefined);
  }

  const embedTotal = draft.embeds.reduce((sum, embed) => sum + embedLength(embed), 0);

  return (
    <DirectoryContext value={directory}>
      <ProblemsContext value={problems}>
        <div
          className="grid h-full grid-cols-2"
          onDragOver={(event) => {
            event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            void attach([...event.dataTransfer.files]);
          }}
          onPaste={(event) => {
            if (event.clipboardData.files.length > 0) void attach([...event.clipboardData.files]);
          }}
        >
          <div className="flex min-w-0 flex-col gap-8 overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-semibold">Editor</h1>
              <button
                type="button"
                className={`${SECONDARY} text-sm`}
                disabled={isDraftEmpty(draft)}
                onClick={() => {
                  clear();
                }}
              >
                Vaciar
              </button>
            </div>
            <SaveTemplate draft={draft} empty={isDraftEmpty(draft)} />
            {saveFailed && (
              <p role="alert" className="text-danger">
                No se pudo guardar el borrador. Los últimos cambios se perderán si cierras la
                aplicación.
              </p>
            )}
            <MarkdownEditor
              tall
              label="Mensaje"
              path="content"
              value={draft.content}
              max={LIMITS.content}
              placeholder="Escribe el mensaje. Usa @ para mencionar, # para canales y : para emojis."
              onChange={(content) => {
                update((current) => ({ ...current, content }));
              }}
            />
            <section aria-labelledby="embeds" className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <h2 id="embeds" className="font-semibold">
                  Embeds
                </h2>
                {draft.embeds.length > 0 && (
                  <Counter length={embedTotal} max={LIMITS.embedsTotal} />
                )}
              </div>
              <p className="text-sm text-muted">
                El borde de color solo existe en los embeds. Las menciones que pongas dentro se ven,
                pero no avisan a nadie: para avisar, escríbelas en el mensaje.
              </p>
              <ProblemText path="embeds" />
              {draft.embeds.map((embed, index) => (
                <EmbedEditor
                  key={embed.id}
                  embed={embed}
                  index={index}
                  count={draft.embeds.length}
                />
              ))}
              <button
                type="button"
                className={`${SECONDARY} self-start`}
                disabled={draft.embeds.length >= LIMITS.embeds}
                onClick={() => {
                  update((current) => ({ ...current, embeds: [...current.embeds, newEmbed()] }));
                }}
              >
                Añadir embed
              </button>
            </section>
            <AttachmentsEditor
              attachments={draft.attachments}
              error={fileError}
              onFiles={(files) => void attach(files)}
            />
            <ButtonsEditor rows={draft.buttonRows} />
          </div>
          <div className="flex h-full min-h-0 min-w-0 flex-col border-l border-line">
            <section
              aria-label="Vista previa"
              className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Vista previa</h2>
                <button
                  type="button"
                  className={`${SECONDARY} text-sm`}
                  onClick={() => {
                    setPreviewTheme(previewTheme === 'dark' ? 'light' : 'dark');
                  }}
                >
                  {previewTheme === 'dark' ? 'Ver en claro' : 'Ver en oscuro'}
                </button>
              </div>
              <MessagePreview draft={draft} botName={botName} theme={previewTheme} />
              {problems.length > 0 && (
                <div className="text-sm">
                  <h3 className="mb-2 font-semibold text-danger">Corrige esto antes de enviar</h3>
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {problems.map(({ path, message }) => (
                      <li key={path + message}>{message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
            {destination && (
              <SendPanel
                draft={draft}
                destination={destination}
                connected={connected}
                hasProblems={problems.length > 0}
              />
            )}
          </div>
          {removed && (
            <div
              role="status"
              className="fixed bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-md border border-line bg-panel px-4 py-2 shadow-lg"
            >
              {removed.label}
              <button type="button" className="font-semibold text-accent" onClick={undoRemoval}>
                Deshacer
              </button>
            </div>
          )}
        </div>
      </ProblemsContext>
    </DirectoryContext>
  );
}
