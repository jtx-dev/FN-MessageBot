export const TIMESTAMP_STYLES = [
  { style: 'F', label: 'Fecha completa y hora' },
  { style: 'f', label: 'Fecha larga y hora' },
  { style: 'D', label: 'Fecha larga' },
  { style: 'd', label: 'Fecha corta' },
  { style: 's', label: 'Fecha corta y hora' },
  { style: 'S', label: 'Fecha corta y hora con segundos' },
  { style: 't', label: 'Hora' },
  { style: 'T', label: 'Hora con segundos' },
  { style: 'R', label: 'Tiempo relativo' },
] as const;

const FORMATS: Record<string, Intl.DateTimeFormatOptions> = {
  t: { timeStyle: 'short' },
  T: { timeStyle: 'medium' },
  d: { dateStyle: 'short' },
  D: { dateStyle: 'long' },
  f: { dateStyle: 'long', timeStyle: 'short' },
  F: { dateStyle: 'full', timeStyle: 'short' },
  s: { dateStyle: 'short', timeStyle: 'short' },
  S: { dateStyle: 'short', timeStyle: 'medium' },
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];

export function formatTimestamp(unix: number, style: string, now = Date.now()): string {
  const date = new Date(unix * 1000);
  if (Number.isNaN(date.getTime())) return 'Fecha no válida';
  if (style !== 'R') return new Intl.DateTimeFormat('es', FORMATS[style]).format(date);
  const seconds = unix - now / 1000;
  const [unit, size] = UNITS.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1];
  return new Intl.RelativeTimeFormat('es').format(Math.round(seconds / size), unit);
}
