import { useState } from 'react';
import type { ConnectionState } from '../../../shared/discord.ts';
import { DestinationForm } from '../connection/DestinationForm.tsx';
import { STATUS_LABELS } from '../connection/messages.ts';
import { TokenForm } from '../connection/TokenForm.tsx';
import { SECONDARY } from '../connection/ui.ts';
import { useCatalog, type Connection } from '../connection/useConnection.ts';
import { ServerDetails } from './ServerDetails.tsx';

interface Props {
  state: ConnectionState;
  connection: Connection;
}

export function ConnectionSettings({ state, connection }: Props) {
  const [confirming, setConfirming] = useState(false);
  const catalog = useCatalog(connection.destination?.guildId ?? '', connection.revision);
  const connected = state.status === 'connected';

  return (
    <>
      <section aria-labelledby="bot" className="flex flex-col gap-4">
        <h2 id="bot" className="font-semibold">
          Bot
        </h2>
        <p>{connected ? `Conectado como ${state.botName}` : STATUS_LABELS[state.status]}</p>
        {connected && !state.tokenSaved && (
          <p role="alert" className="text-danger">
            Windows no permitió cifrar el token, así que no se guardó. Tendrás que escribirlo cada
            vez que abras la aplicación.
          </p>
        )}
        <details open={state.status === 'invalid-token'}>
          <summary className="cursor-pointer text-sm">Cambiar el token</summary>
          <div className="mt-4">
            <TokenForm submitLabel="Cambiar token" />
          </div>
        </details>
        {confirming ? (
          <div className="flex flex-col gap-3">
            <p>El bot se desconectará y tendrás que volver a escribir el token.</p>
            <div className="flex gap-3">
              <button
                type="button"
                className={`${SECONDARY} text-danger`}
                onClick={() => void window.api.forgetToken()}
              >
                Olvidar token
              </button>
              <button
                type="button"
                className={SECONDARY}
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`${SECONDARY} self-start`}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Desconectar y olvidar el token
          </button>
        )}
      </section>
      <section aria-labelledby="server" className="flex flex-col gap-4">
        <h2 id="server" className="font-semibold">
          Servidor y pruebas
        </h2>
        {connected ? (
          <DestinationForm connection={connection} />
        ) : (
          <p className="text-muted">Disponible cuando el bot esté conectado.</p>
        )}
        {catalog && <ServerDetails catalog={catalog} />}
      </section>
    </>
  );
}
