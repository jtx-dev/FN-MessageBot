import type { AppInfo, Theme } from '../../../shared/app.ts';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Oscuro' },
  { value: 'light', label: 'Claro' },
];

interface Props {
  info: AppInfo | undefined;
  onThemeChange: (theme: Theme) => void;
}

export function SettingsView({ info, onThemeChange }: Props) {
  if (!info) return <p className="text-muted">Cargando…</p>;

  return (
    <div className="flex max-w-xl flex-col gap-8">
      <fieldset>
        <legend className="mb-3 font-semibold">Tema</legend>
        <div className="flex gap-6">
          {THEMES.map(({ value, label }) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="theme"
                className="accent-accent"
                checked={info.theme === value}
                onChange={() => {
                  onThemeChange(value);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <section aria-labelledby="about">
        <h2 id="about" className="mb-3 font-semibold">
          Acerca de
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Versión</dt>
          <dd>{info.version}</dd>
          <dt className="text-muted">Base de datos</dt>
          <dd>
            SQLite {info.sqliteVersion}, esquema {info.schemaVersion}
          </dd>
        </dl>
      </section>
    </div>
  );
}
