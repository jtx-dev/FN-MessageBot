import { describe, expect, it } from 'vitest';
import { findAttribution } from '../../scripts/attribution.ts';

describe('findAttribution', () => {
  it.each([
    'Co-Authored-By: Someone <someone@example.com>',
    'CO-AUTHORED-BY: Someone <someone@example.com>',
    '🤖 Generated with a tool',
  ])('rejects %s', (line) => {
    expect(findAttribution(`feat: algo\n\n${line}\n`)).toEqual([line]);
  });

  it('accepts a normal message', () => {
    expect(findAttribution('feat(editor): añade selector de color\n\nDetalle.\n')).toEqual([]);
  });
});
