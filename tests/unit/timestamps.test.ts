import { describe, expect, it } from 'vitest';
import { formatTimestamp } from '../../src/shared/timestamps.ts';

describe('formatTimestamp', () => {
  const now = Date.UTC(2026, 0, 1);
  it.each([
    [2 * 3600, 'dentro de 2 horas'],
    [-3 * 86_400, 'hace 3 días'],
    [30, 'dentro de 30 segundos'],
  ])('shows %i seconds as relative time', (seconds, expected) => {
    expect(formatTimestamp(now / 1000 + seconds, 'R', now)).toBe(expected);
  });

  it('formats dates and survives impossible ones', () => {
    expect(formatTimestamp(now / 1000 + 43_200, 'D')).toBe('1 de enero de 2026');
    expect(formatTimestamp(9_999_999_999_999, 'f')).toBe('Fecha no válida');
  });
});
