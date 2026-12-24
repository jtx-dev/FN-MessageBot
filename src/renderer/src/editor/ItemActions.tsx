const ACTION =
  'h-8 min-w-8 rounded px-2 text-sm text-muted hover:bg-canvas hover:text-ink disabled:opacity-40';

interface Props {
  /** Names the item for screen readers, for example "embed 2". */
  name: string;
  index: number;
  count: number;
  onMove: (offset: -1 | 1) => void;
  onDuplicate?: (() => void) | undefined;
  onRemove: () => void;
}

export function ItemActions({ name, index, count, onMove, onDuplicate, onRemove }: Props) {
  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        className={ACTION}
        aria-label={`Subir ${name}`}
        title="Subir"
        disabled={index === 0}
        onClick={() => {
          onMove(-1);
        }}
      >
        ↑
      </button>
      <button
        type="button"
        className={ACTION}
        aria-label={`Bajar ${name}`}
        title="Bajar"
        disabled={index === count - 1}
        onClick={() => {
          onMove(1);
        }}
      >
        ↓
      </button>
      {onDuplicate && (
        <button
          type="button"
          className={ACTION}
          aria-label={`Duplicar ${name}`}
          onClick={onDuplicate}
        >
          Duplicar
        </button>
      )}
      <button type="button" className={ACTION} aria-label={`Eliminar ${name}`} onClick={onRemove}>
        Eliminar
      </button>
    </div>
  );
}
