import { useId } from 'react';
import { FIELD } from '../connection/ui.ts';
import { Counter, ProblemText, useProblems } from './problems.tsx';

interface Props {
  label: string;
  path: string;
  value: string;
  max?: number;
  type?: 'text' | 'url';
  placeholder?: string;
  onChange: (value: string) => void;
}

export function TextField({
  label,
  path,
  value,
  max,
  type = 'text',
  placeholder,
  onChange,
}: Props) {
  const id = useId();
  const invalid = useProblems(path).length > 0;
  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        {max !== undefined && <Counter length={value.length} max={max} />}
      </div>
      <input
        id={id}
        type={type}
        className={FIELD}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${path}-problem` : undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <ProblemText path={path} />
    </div>
  );
}
