import { useEffect, useState } from 'react';
import type { AppInfo, Theme } from '../../shared/app.ts';
import { PendingView } from './views/PendingView.tsx';
import { SettingsView } from './views/SettingsView.tsx';

const SECTIONS = ['Editor', 'Plantillas', 'Programados', 'Historial', 'Ajustes'] as const;
type Section = (typeof SECTIONS)[number];

export function App() {
  const [section, setSection] = useState<Section>('Editor');
  const [info, setInfo] = useState<AppInfo>();
  const [error, setError] = useState<string>();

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
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto p-8">
        <h1 className="mb-6 text-2xl font-semibold">{section}</h1>
        {error && (
          <p role="alert" className="mb-6 text-danger">
            {error}
          </p>
        )}
        {section === 'Ajustes' ? (
          <SettingsView info={info} onThemeChange={(next) => void changeTheme(next)} />
        ) : (
          <PendingView />
        )}
      </main>
    </div>
  );
}
