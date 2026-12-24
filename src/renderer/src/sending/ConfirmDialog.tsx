import { useEffect, useRef, useState } from 'react';
import type { ChannelSummary } from '../../../shared/discord.ts';
import { findMentions, MAX_NOTIFIED, type Notify } from '../../../shared/mentions.ts';
import { draftFiles, type MessageDraft } from '../../../shared/message.ts';
import { PRIMARY, SECONDARY } from '../connection/ui.ts';
import { useDirectory } from '../server/directory.ts';

interface Props {
  draft: MessageDraft;
  channel: ChannelSummary;
  sending: boolean;
  error: string | undefined;
  onConfirm: (notify: Notify) => void;
  onCancel: () => void;
}

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

function describeContent(draft: MessageDraft): string {
  const buttons = draft.buttonRows.reduce((sum, row) => sum + row.buttons.length, 0);
  const files = draftFiles(draft).length;
  return [
    draft.content.trim() && 'texto',
    draft.embeds.length && plural(draft.embeds.length, 'embed', 'embeds'),
    files && plural(files, 'archivo', 'archivos'),
    buttons && plural(buttons, 'botón', 'botones'),
  ]
    .filter(Boolean)
    .join(', ');
}

export function ConfirmDialog({ draft, channel, sending, error, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { catalog, members, requestMember } = useDirectory();
  const mentions = findMentions(draft.content);
  const [notify, setNotify] = useState<Notify>(() => ({
    users: mentions.users.slice(0, MAX_NOTIFIED),
    roles: mentions.roles.slice(0, MAX_NOTIFIED),
    // Never on by default: it needs a deliberate second step.
    everyone: false,
  }));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    notify.users.forEach(requestMember);
  }, [notify.users, requestMember]);

  const toggle = (kind: 'users' | 'roles', id: string, on: boolean) => {
    setNotify((current) => ({
      ...current,
      [kind]: on ? [...current[kind], id] : current[kind].filter((other) => other !== id),
    }));
  };
  const broadcast = mentions.broadcasts.map((name) => `@${name}`).join(' y ');
  const nobody = mentions.users.length + mentions.roles.length + mentions.broadcasts.length === 0;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      className="m-auto w-full max-w-lg rounded-lg border border-line bg-panel p-6 text-ink backdrop:bg-black/60"
      onCancel={(event) => {
        event.preventDefault();
        if (!sending) onCancel();
      }}
    >
      <div className="flex flex-col gap-5">
        <h2 id="confirm-title" className="text-xl font-semibold">
          Enviar a #{channel.name}
        </h2>
        <p>Se publicará: {describeContent(draft)}.</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">A quién se avisará</legend>
          {nobody && <p className="text-muted">A nadie: el mensaje no tiene menciones.</p>}
          {mentions.roles.map((id) => {
            const role = catalog.roles.find((item) => item.id === id);
            const silent = !role?.mentionable && !channel.canMentionEveryone;
            return (
              <div key={id}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={notify.roles.includes(id)}
                    onChange={(event) => {
                      toggle('roles', id, event.target.checked);
                    }}
                  />
                  Rol @{role?.name ?? 'desconocido'}
                </label>
                {silent && (
                  <p className="pl-6 text-sm text-danger">
                    No recibirá el aviso: el rol no es mencionable y el bot no tiene permiso para
                    mencionarlo.
                  </p>
                )}
              </div>
            );
          })}
          {mentions.users.map((id) => (
            <label key={id} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-accent"
                checked={notify.users.includes(id)}
                onChange={(event) => {
                  toggle('users', id, event.target.checked);
                }}
              />
              @{members.get(id) ?? `persona ${id}`}
            </label>
          ))}
          {broadcast && (
            <div className="rounded-md border border-danger p-3">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={notify.everyone}
                  onChange={(event) => {
                    setNotify({ ...notify, everyone: event.target.checked });
                  }}
                />
                Avisar a {broadcast}
              </label>
              <p className="mt-1 pl-6 text-sm">
                {channel.canMentionEveryone
                  ? 'Puede avisar a todas las personas con acceso al canal. Si no lo marcas, el texto se verá, pero no avisará.'
                  : 'El bot no tiene permiso para usar esta mención en el canal, así que no avisará a nadie.'}
              </p>
            </div>
          )}
          {(notify.users.length > MAX_NOTIFIED || notify.roles.length > MAX_NOTIFIED) && (
            <p role="alert" className="text-danger">
              Discord admite avisar como máximo a {MAX_NOTIFIED} personas y {MAX_NOTIFIED} roles.
            </p>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button type="button" className={SECONDARY} disabled={sending} onClick={onCancel}>
            Cancelar
          </button>
          <button
            type="button"
            className={PRIMARY}
            disabled={
              sending || notify.users.length > MAX_NOTIFIED || notify.roles.length > MAX_NOTIFIED
            }
            onClick={() => {
              onConfirm(notify);
            }}
          >
            {sending ? 'Enviando…' : 'Enviar ahora'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
