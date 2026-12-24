import { describe, expect, it } from 'vitest';
import { findSecrets } from '../../scripts/secrets.ts';

// Assembled at runtime so that no scanner mistakes this file for a leak.
const fakeToken = ['M'.repeat(26), 'a'.repeat(6), 'b'.repeat(38)].join('.');
const fakeWebhook = ['https://discord.com/api', 'webhooks', '123', 'abc'].join('/');

describe('findSecrets', () => {
  it('finds a token and reports its line without the value', () => {
    expect(findSecrets(`uno\ntoken=${fakeToken}\n`)).toEqual([
      { name: 'token de Discord', line: 2 },
    ]);
  });

  it('finds a webhook URL', () => {
    expect(findSecrets(fakeWebhook)).toEqual([{ name: 'webhook de Discord', line: 1 }]);
  });

  it('ignores ordinary text and versions', () => {
    expect(findSecrets('discord.js 14.29.0 https://discord.com/developers')).toEqual([]);
  });
});
