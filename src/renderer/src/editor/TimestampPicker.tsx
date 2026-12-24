import { useState } from 'react';
import { formatTimestamp, TIMESTAMP_STYLES } from '../../../shared/timestamps.ts';
import { FIELD, SECONDARY } from '../connection/ui.ts';
import { fromLocalInput, toLocalInput } from './dates.ts';

export function TimestampPicker({ onPick }: { onPick: (value: string) => void }) {
  const [value, setValue] = useState(() => toLocalInput(new Date()));
  const [style, setStyle] = useState('F');
  const date = fromLocalInput(value);
  const unix = Math.floor((date?.getTime() ?? 0) / 1000);

  return (
    <div className="flex flex-col gap-3 rounded-md border border-line p-3 text-sm">
      <label className="flex flex-col gap-1">
        Fecha y hora
        <input
          type="datetime-local"
          className={FIELD}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </label>
      <label className="flex flex-col gap-1">
        Formato
        <select
          className={FIELD}
          value={style}
          onChange={(event) => {
            setStyle(event.target.value);
          }}
        >
          {TIMESTAMP_STYLES.map((option) => (
            <option key={option.style} value={option.style}>
              {option.label}
              {date && `: ${formatTimestamp(unix, option.style)}`}
            </option>
          ))}
        </select>
      </label>
      <p className="text-muted">Cada persona la verá en su propia zona horaria.</p>
      <button
        type="button"
        className={`${SECONDARY} self-start`}
        disabled={!date}
        onClick={() => {
          onPick(`<t:${String(unix)}:${style}>`);
        }}
      >
        Insertar fecha
      </button>
    </div>
  );
}
