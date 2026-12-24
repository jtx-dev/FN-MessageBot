import { useState } from 'react';
import type { Image } from '../../../shared/message.ts';
import { FIELD, SECONDARY } from '../connection/ui.ts';
import { assetUrl, FileButton, importFile } from './files.tsx';
import { ProblemText, useProblems } from './problems.tsx';

interface Props {
  label: string;
  path: string;
  value: Image | null;
  onChange: (value: Image | null) => void;
}

export function ImageField({ label, path, value, onChange }: Props) {
  const [error, setError] = useState<string>();
  const invalid = useProblems(path).length > 0;

  async function choose(files: File[]) {
    const [file] = files;
    if (!file) return;
    try {
      onChange({ kind: 'file', asset: await importFile(file) });
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo añadir la imagen.');
    }
  }

  return (
    <div
      className="flex flex-col gap-1 text-sm"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void choose([...event.dataTransfer.files]);
      }}
      onPaste={(event) => {
        if (event.clipboardData.files.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        void choose([...event.clipboardData.files]);
      }}
    >
      <span>{label}</span>
      <div className="flex items-center gap-2">
        {value?.kind === 'file' ? (
          <>
            <img src={assetUrl(value.asset)} alt="" className="size-10 rounded object-cover" />
            <span className="min-w-0 flex-1 truncate">{value.asset.name}</span>
          </>
        ) : (
          <input
            type="url"
            aria-label={`${label}: enlace`}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${path}-problem` : undefined}
            placeholder="https:// o arrastra una imagen"
            className={FIELD}
            value={value?.url ?? ''}
            onChange={(event) => {
              const url = event.target.value.trim();
              onChange(url ? { kind: 'url', url } : null);
            }}
          />
        )}
        {value ? (
          <button
            type="button"
            className={SECONDARY}
            aria-label={`Quitar ${label.toLowerCase()}`}
            onClick={() => {
              onChange(null);
            }}
          >
            Quitar
          </button>
        ) : (
          <FileButton
            label="Elegir"
            accept="image/png,image/jpeg,image/gif,image/webp"
            onFiles={(files) => void choose(files)}
          />
        )}
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <ProblemText path={path} />
    </div>
  );
}
