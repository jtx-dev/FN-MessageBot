import { useEffect, useState } from 'react';
import type { AppInfo, Theme } from '../../shared/app.ts';
import { ConnectionStatus } from './connection/ConnectionStatus.tsx';
import { useCatalog, useConnection } from './connection/useConnection.ts';
import { ConnectionSettings } from './views/ConnectionSettings.tsx';
import { EditorView } from './views/EditorView.tsx';
import { PendingView } from './views/PendingView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { TemplatesView } from './views/TemplatesView.tsx';
import { SetupView } from './views/SetupView.tsx';

const SECTIONS = ['Editor', 'Plantillas', 'Programados', 'Historial', 'Ajustes'] as const;
type Section = (typeof SECTIONS)[number];

export function App() {
  const [section, setSection] = useState<Section>('Editor');
  const [info, setInfo] = useState<AppInfo>();
  const [error, setError] = useState<string>();
  const connection = useConnection();
  const { state, destination } = connection;
  const guildId = destination?.guildId ?? '';
  const catalog = useCatalog(guildId, connection.revision);

  useEffect(() => {
    window.api.getAppInfo().then(setInfo, () => {
      setError('No se pudieron leer los datos de la aplicación. Ciérrala y vuelve a abrirla.');
    });
  }, []);

  const theme = info?.theme ?? 'dark';
  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
  }, [theme]);

  async function changeTheme(next: Theme) {
    try {
      await window.api.setTheme(next);
      setInfo((current) => current && { ...current, theme: next });
      setError(undefined);
    } catch {
      setError('No se pudo guardar el tema. Inténtalo de nuevo.');
    }
  }

  if (!state || destination === undefined) return null;
  if (state.status === 'no-token' || (state.status === 'connected' && !destination)) {
    return <SetupView state={state} connection={connection} />;
  }

  return (
    <div className="flex h-screen">
      <nav
        aria-label="Secciones"
        className="flex w-52 shrink-0 flex-col gap-1 border-r border-line bg-panel p-3"
      >
        <p className="px-3 pt-2 pb-5 font-semibold">FN-MessageBot</p>
        {SECTIONS.map((name) => (
          <button
            key={name}
            type="button"
            aria-current={name === section ? 'page' : undefined}
            onClick={() => {
              setSection(name);
            }}
            className="rounded-md px-3 py-2 text-left text-sm text-muted hover:text-ink aria-[current=page]:bg-canvas aria-[current=page]:font-semibold aria-[current=page]:text-accent"
          >
            {name}
          </button>
        ))}
        <div className="mt-auto border-t border-line px-3 pt-4 pb-2">
          <ConnectionStatus state={state} />
        </div>
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto">
        {section === 'Editor' ? (
          <EditorView
            key={guildId}
            destination={destination}
            connected={state.status === 'connected'}
            catalog={catalog}
            botName={state.status === 'connected' ? state.botName : 'Tu bot'}
          />
        ) : (
          <div className="p-8">
            <h1 className="mb-6 text-2xl font-semibold">{section}</h1>
            {error && (
              <p role="alert" className="mb-6 text-danger">
                {error}
              </p>
            )}
            {section === 'Ajustes' ? (
              <div className="flex max-w-xl flex-col gap-10">
                <ConnectionSettings state={state} connection={connection} />
                <SettingsView info={info} onThemeChange={(next) => void changeTheme(next)} />
              </div>
            ) : section === 'Plantillas' ? (
              <TemplatesView
                onOpen={() => {
                  setSection('Editor');
                }}
              />
            ) : (
              <PendingView />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
