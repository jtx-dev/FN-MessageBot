import type { ConnectionState } from '../../../shared/discord.ts';
import { DestinationForm } from '../connection/DestinationForm.tsx';
import { TokenForm } from '../connection/TokenForm.tsx';
import type { Connection } from '../connection/useConnection.ts';

interface Props {
  state: ConnectionState;
  connection: Connection;
}

export function SetupView({ state, connection }: Props) {
  const needsToken = state.status === 'no-token';
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 p-8">
      <p className="font-semibold text-accent">FN-MessageBot</p>
      {needsToken ? (
        <>
          <h1 className="text-2xl font-semibold">Conecta tu bot</h1>
          {state.unreadable && (
            <p role="alert" className="text-danger">
              No se pudo leer el token guardado. Vuelve a introducirlo.
            </p>
          )}
          <p>
            En el portal de desarrolladores de Discord, abre tu aplicación, entra en Bot y copia el
            token.
          </p>
          <TokenForm submitLabel="Conectar" />
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">Elige dónde hacer pruebas</h1>
          <DestinationForm connection={connection} />
        </>
      )}
    </main>
  );
}
