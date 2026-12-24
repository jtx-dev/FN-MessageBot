import { execFileSync } from 'node:child_process';
import { findSecrets } from './secrets.ts';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

const mode = process.argv[2];
if (mode !== '--staged' && mode !== '--all') {
  console.error('Uso: check-secrets.ts --staged | --all');
  process.exit(2);
}

const files = (
  mode === '--staged'
    ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z')
    : git('ls-files', '-z')
)
  .split('\0')
  .filter(Boolean);

// Read from the index: it is what will actually be committed.
const problems = files.flatMap((file) =>
  findSecrets(git('show', `:${file}`)).map(({ name, line }) => `${file}:${String(line)} (${name})`),
);

if (problems.length > 0) {
  console.error('Posibles secretos detectados. Quítalos antes de continuar:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
