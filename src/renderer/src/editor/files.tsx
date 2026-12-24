import { LIMITS } from '../../../shared/limits.ts';
import type { Asset } from '../../../shared/message.ts';
import { SECONDARY } from '../connection/ui.ts';

/** Copies a file into the app. Throws an error with a message for the user. */
export async function importFile(file: File): Promise<Asset> {
  if (file.size === 0) throw new Error(`"${file.name}" está vacío.`);
  if (file.size > LIMITS.fileBytes) {
    throw new Error(`"${file.name}" supera los 20 MiB que admite Discord.`);
  }
  try {
    return await window.api.addAsset({
      name: file.name || 'archivo',
      data: new Uint8Array(await file.arrayBuffer()),
    });
  } catch {
    throw new Error(`No se pudo leer "${file.name}". Comprueba que el archivo siga existiendo.`);
  }
}

export const assetUrl = (asset: Asset) => `app://assets/${asset.hash}`;

export function formatSize(bytes: number): string {
  const units = bytes < 1024 * 1024 ? (['KB', 1024] as const) : (['MB', 1024 * 1024] as const);
  return `${(bytes / units[1]).toLocaleString('es', { maximumFractionDigits: 1 })} ${units[0]}`;
}

interface Props {
  label: string;
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}

export function FileButton({ label, accept, multiple, onFiles }: Props) {
  return (
    <label
      className={`${SECONDARY} relative cursor-pointer text-sm whitespace-nowrap has-focus-visible:outline-2 has-focus-visible:outline-accent`}
    >
      {label}
      <input
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </label>
  );
}
