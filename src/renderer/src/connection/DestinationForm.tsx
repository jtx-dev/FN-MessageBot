import { useState } from 'react';
import type { ChannelSummary } from '../../../shared/discord.ts';
import { PERMISSION_LABELS } from './messages.ts';
import { FIELD, PRIMARY } from './ui.ts';
import { useCatalog, type Connection } from './useConnection.ts';

const describe = (channel: ChannelSummary) =>
  channel.parentName ? `${channel.name} (${channel.parentName})` : channel.name;

export function DestinationForm({ connection }: { connection: Connection }) {
  const { guilds, destination, revision, saveDestination } = connection;
  const [chosenGuild, setChosenGuild] = useState(destination?.guildId);
  const [chosenChannel, setChosenChannel] = useState(destination?.testChannelId);
  const [result, setResult] = useState<'saved' | 'failed'>();

  const guildId = guilds.some(({ id }) => id === chosenGuild)
    ? (chosenGuild ?? '')
    : (guilds[0]?.id ?? '');
  const channels = useCatalog(guildId, revision)?.channels ?? [];
  const channel = channels.find(({ id }) => id === chosenChannel);

  if (guilds.length === 0) {
    return (
      <p>
        El bot todavía no está en ningún servidor. Invítalo desde la sección OAuth2 del portal de
        Discord; aparecerá aquí automáticamente.
      </p>
    );
  }

  async function submit() {
    if (!channel) return;
    try {
      await saveDestination({ guildId, testChannelId: channel.id });
      setResult('saved');
    } catch {
      setResult('failed');
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-2">
        Servidor
        <select
          className={FIELD}
          value={guildId}
          onChange={(event) => {
            setChosenGuild(event.target.value);
            setChosenChannel(undefined);
            setResult(undefined);
          }}
        >
          {guilds.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2">
        Canal de pruebas
        <select
          className={FIELD}
          value={channel?.id ?? ''}
          onChange={(event) => {
            setChosenChannel(event.target.value);
            setResult(undefined);
          }}
        >
          <option value="" disabled>
            Elige un canal
          </option>
          {channels.map((item) => (
            <option key={item.id} value={item.id}>
              {describe(item)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-muted">
        Usa un canal privado: aquí llegarán los mensajes que envíes para revisar su aspecto.
      </p>
      {channel && channel.missingPermissions.length > 0 && (
        <p role="alert" className="text-danger">
          Al bot le faltan permisos en este canal:{' '}
          {channel.missingPermissions.map((key) => PERMISSION_LABELS[key]).join(', ')}.
        </p>
      )}
      {result === 'failed' && (
        <p role="alert" className="text-danger">
          No se pudo guardar. Comprueba que el canal siga existiendo e inténtalo de nuevo.
        </p>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" className={PRIMARY} disabled={!channel}>
          Guardar
        </button>
        {result === 'saved' && <p role="status">Guardado</p>}
      </div>
    </form>
  );
}
