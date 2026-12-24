import { useId, useState } from 'react';
import { FIELD, PRIMARY, SECONDARY } from '../connection/ui.ts';

export interface TemplateDetails {
  name: string;
  folder: string;
}

interface Props {
  initial: TemplateDetails;
  folders: string[];
  onSave: (details: TemplateDetails) => Promise<void>;
  onCancel: () => void;
}

export function TemplateForm({ initial, folders, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial.name);
  const [folder, setFolder] = useState(initial.folder);
  const [failed, setFailed] = useState(false);
  const list = useId();

  return (
    <form
      aria-label="Datos de la plantilla"
      className="flex flex-col gap-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ name: name.trim(), folder: folder.trim() }).catch(() => {
          setFailed(true);
        });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          Nombre de la plantilla
          <input
            autoFocus
            type="text"
            className={FIELD}
            maxLength={100}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          Carpeta (opcional)
          <input
            type="text"
            className={FIELD}
            maxLength={60}
            list={list}
            value={folder}
            onChange={(event) => {
              setFolder(event.target.value);
            }}
          />
        </label>
        <datalist id={list}>
          {folders.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </div>
      {failed && (
        <p role="alert" className="text-danger">
          No se pudo guardar la plantilla. Inténtalo de nuevo.
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" className={PRIMARY} disabled={!name.trim()}>
          Guardar plantilla
        </button>
        <button type="button" className={SECONDARY} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function listFolders(templates: { folder: string }[]): string[] {
  return [...new Set(templates.map(({ folder }) => folder))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
}
