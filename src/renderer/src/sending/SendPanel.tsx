import { useState } from 'react';
import type { Destination } from '../../../shared/discord.ts';
import { NOBODY } from '../../../shared/mentions.ts';
import type { MessageDraft } from '../../../shared/message.ts';
import { hasSendableContent, requiredPermissions } from '../../../shared/sending.ts';
import { PERMISSION_LABELS } from '../connection/messages.ts';
import { FIELD, PRIMARY, SECONDARY } from '../connection/ui.ts';
import { useEditor } from '../editor/store.ts';
import { useDirectory } from '../server/directory.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { useSend } from './useSend.ts';

interface Props {
  draft: MessageDraft;
  destination: Destination;
  connected: boolean;
  hasProblems: boolean;
}

const KINDS = { text: '#', announcement: '📢 ', thread: '🧵 ' } as const;

export function SendPanel({ draft, destination, connected, hasProblems }: Props) {
  const { channels } = useDirectory().catalog;
  const channelId = useEditor((state) => state.channelId);
  const setChannelId = useEditor((state) => state.setChannelId);
  const [confirming, setConfirming] = useState(false);
  const { status, send } = useSend();

  const required = requiredPermissions(draft);
  const missingIn = (id: string) =>
    channels
      .find((channel) => channel.id === id)
      ?.missingPermissions.filter((permission) => required.includes(permission)) ?? [];
  const channel = channels.find(({ id }) => id === channelId);
  const missing = channel ? missingIn(channel.id) : [];
  const missingInTest = missingIn(destination.testChannelId);

  const sending = status?.kind === 'sending';
  let blocked: string | undefined;
  if (!connected) blocked = 'Podrás enviar cuando el bot esté conectado.';
  else if (!hasSendableContent(draft)) blocked = 'Escribe un texto o añade un embed o un archivo.';
  else if (hasProblems) blocked = 'Corrige los avisos de la vista previa antes de enviar.';

  const base = { guildId: destination.guildId, draft };

  return (
    <section
      aria-label="Enviar"
      className="flex flex-col gap-3 border-t border-line bg-panel p-4 text-sm"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-40 flex-1 flex-col gap-1">
          <label htmlFor="send-channel">Canal</label>
          <select
            id="send-channel"
            className={FIELD}
            value={channel?.id ?? ''}
            onChange={(event) => {
              setChannelId(event.target.value);
            }}
          >
            <option value="" disabled>
              Elige un canal
            </option>
            {channels.map((item) => (
              <option key={item.id} value={item.id}>
                {KINDS[item.kind]}
                {item.name}
                {missingIn(item.id).length > 0 && ' (faltan permisos)'}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className={SECONDARY}
          disabled={!!blocked || sending || missingInTest.length > 0}
          title="Llega al canal de pruebas sin avisar a nadie"
          onClick={() =>
            void send({
              ...base,
              mode: 'test',
              channelId: destination.testChannelId,
              notify: NOBODY,
            })
          }
        >
          Enviar a pruebas
        </button>
        <button
          type="button"
          className={PRIMARY}
          disabled={!!blocked || sending || !channel || missing.length > 0}
          onClick={() => {
            setConfirming(true);
          }}
        >
          Enviar…
        </button>
      </div>
      {blocked && <p className="text-muted">{blocked}</p>}
      {missing.length > 0 && (
        <p role="alert" className="text-danger">
          Al bot le faltan permisos en #{channel?.name}:{' '}
          {missing.map((key) => PERMISSION_LABELS[key]).join(', ')}.
        </p>
      )}
      {missingInTest.length > 0 && (
        <p role="alert" className="text-danger">
          Al bot le faltan permisos en el canal de pruebas:{' '}
          {missingInTest.map((key) => PERMISSION_LABELS[key]).join(', ')}.
        </p>
      )}
      {!confirming && status && (
        <div role="status">
          {status.kind === 'sending' && 'Enviando…'}
          {status.kind === 'failed' && <p className="text-danger">{status.message}</p>}
          {status.kind === 'sent' && (
            <p>
              {status.test ? 'Enviado al canal de pruebas, sin avisar a nadie. ' : 'Enviado. '}
              <a
                href={status.url}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-accent underline"
              >
                Ver en Discord
              </a>
            </p>
          )}
        </div>
      )}
      {confirming && channel && (
        <ConfirmDialog
          draft={draft}
          channel={channel}
          sending={sending}
          error={status?.kind === 'failed' ? status.message : undefined}
          onCancel={() => {
            setConfirming(false);
          }}
          onConfirm={(notify) => {
            void send({ ...base, mode: 'live', channelId: channel.id, notify }).then((sent) => {
              if (sent) setConfirming(false);
            });
          }}
        />
      )}
    </section>
  );
}
