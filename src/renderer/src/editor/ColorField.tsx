import { useState } from 'react';
import { FIELD, SECONDARY } from '../connection/ui.ts';

const STORAGE_KEY = 'recent-colors';
const DEFAULTS = [0xe8b54a, 0xd64550, 0x3f8efc, 0x34b27b, 0x9b5de5];

export const toHex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

export function parseHex(text: string): number | null {
  const digits = /^#?([\da-f]{6})$/i.exec(text.trim())?.[1];
  return digits ? parseInt(digits, 16) : null;
}

function loadRecent(): number[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (Array.isArray(stored)) {
      return stored.filter((color): color is number => Number.isInteger(color));
    }
  } catch {
    // Damaged data only loses the recent colours.
  }
  return [];
}

interface Props {
  value: number | null;
  onChange: (color: number | null) => void;
}

export function ColorField({ value, onChange }: Props) {
  const [typed, setTyped] = useState<string>();
  const [recent, setRecent] = useState(loadRecent);
  const swatches = [...new Set([...recent, ...DEFAULTS])].slice(0, 8);

  const remember = () => {
    if (value === null) return;
    const next = [value, ...recent.filter((color) => color !== value)].slice(0, 8);
    setRecent(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1">Color del borde</legend>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          aria-label="Selector de color"
          className="h-10 w-12 cursor-pointer rounded-md border border-line bg-canvas p-1"
          value={toHex(value ?? 0)}
          onChange={(event) => {
            onChange(parseHex(event.target.value));
          }}
          onBlur={remember}
        />
        <input
          type="text"
          aria-label="Color hexadecimal"
          className={`${FIELD} w-28!`}
          placeholder="Sin color"
          value={typed ?? (value === null ? '' : toHex(value))}
          onChange={(event) => {
            const { value: text } = event.target;
            setTyped(text);
            const color = parseHex(text);
            if (color !== null) onChange(color);
          }}
          onBlur={() => {
            setTyped(undefined);
            remember();
          }}
        />
        {swatches.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`Usar ${toHex(color)}`}
            aria-pressed={color === value}
            className="size-7 rounded-full border-2 border-line aria-pressed:border-ink"
            style={{ backgroundColor: toHex(color) }}
            onClick={() => {
              onChange(color);
            }}
          />
        ))}
        <button
          type="button"
          className={SECONDARY}
          aria-pressed={value === null}
          onClick={() => {
            onChange(null);
          }}
        >
          Sin color
        </button>
      </div>
    </fieldset>
  );
}
