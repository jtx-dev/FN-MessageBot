import { createContext, use } from 'react';
import type { Problem } from '../../../shared/validation.ts';

export const ProblemsContext = createContext<Problem[]>([]);

export function useProblems(path: string): string[] {
  return use(ProblemsContext)
    .filter((problem) => problem.path === path)
    .map(({ message }) => message);
}

export function ProblemText({ path }: { path: string }) {
  const messages = useProblems(path);
  if (messages.length === 0) return null;
  return (
    <p id={`${path}-problem`} className="text-sm text-danger">
      {messages.join(' ')}
    </p>
  );
}

export function Counter({ length, max }: { length: number; max: number }) {
  return (
    <span className={`text-xs tabular-nums ${length > max ? 'text-danger' : 'text-muted'}`}>
      {length}/{max}
    </span>
  );
}
