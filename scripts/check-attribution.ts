import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { findAttribution } from './attribution.ts';

const target = process.argv[2];
if (!target) {
  console.error('Uso: check-attribution.ts <archivo del mensaje> | --history');
  process.exit(2);
}

const text =
  target === '--history'
    ? execFileSync('git', ['log', '--format=%an <%ae>%n%cn <%ce>%n%B'], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      })
    : readFileSync(target, 'utf8');

const matches = findAttribution(text);
if (matches.length > 0) {
  console.error('Atribución no permitida en los commits:');
  for (const line of matches) console.error(`  ${line.trim()}`);
  process.exit(1);
}
