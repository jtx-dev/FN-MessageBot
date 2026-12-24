import { useEffect, useState } from 'react';
import { FIELD } from '../connection/ui.ts';
import { useDirectory } from '../server/directory.ts';
import { searchEmojis, type EmojiChoice } from './emoji.ts';

export function EmojiPicker({ onPick }: { onPick: (value: string) => void }) {
  const { catalog } = useDirectory();
  const [query, setQuery] = useState('');
  const [choices, setChoices] = useState<EmojiChoice[]>([]);

  useEffect(() => {
    let current = true;
    void searchEmojis(query, catalog.emojis, 80).then((found) => {
      if (current) setChoices(found);
    });
    return () => {
      current = false;
    };
  }, [query, catalog]);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line p-3">
      <input
        autoFocus
        type="search"
        className={FIELD}
        aria-label="Buscar emoji"
        placeholder="Buscar emoji"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
        {choices.map(({ value, label, imageUrl }) => (
          <button
            key={value}
            type="button"
            title={label}
            aria-label={label}
            className="grid size-9 place-items-center rounded text-xl hover:bg-canvas"
            onClick={() => {
              onPick(value);
            }}
          >
            {imageUrl ? <img src={imageUrl} alt="" className="size-6 object-contain" /> : value}
          </button>
        ))}
        {choices.length === 0 && <p className="text-sm text-muted">No hay resultados.</p>}
      </div>
    </div>
  );
}
