import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

const executable = resolve('release/win-unpacked/FN-MessageBot.exe');

// The fuses disable the Node inspector, so this connects to Chromium instead.
test('the packaged app opens and uses node:sqlite', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'fn-packaged-'));
  const child = spawn(executable, [`--user-data-dir=${userData}`, '--remote-debugging-port=0']);
  const exited = new Promise((done) => child.once('exit', done));
  try {
    const portFile = join(userData, 'DevToolsActivePort');
    await expect.poll(() => existsSync(portFile), { timeout: 20_000 }).toBe(true);
    const port = readFileSync(portFile, 'utf8').split('\n')[0] ?? '';
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    const context = browser.contexts()[0];
    await expect.poll(() => context?.pages().length).toBe(1);
    const page = context?.pages()[0];
    if (!page) throw new Error('No window');

    expect(page.url()).toBe('app://bundle/');
    await expect(page.getByRole('heading', { name: 'Conecta tu bot' })).toBeVisible();
    expect(await page.evaluate('window.api.getAppInfo()')).toMatchObject({
      sqliteVersion: expect.stringMatching(/^\d+\.\d+/),
      schemaVersion: 1,
    });
    await page.screenshot({ path: 'test-results/packaged.png' });
    expect(existsSync(join(userData, 'fn-messagebot.db'))).toBe(true);
    await page.close();
    await exited;
  } finally {
    child.kill();
    await exited;
    rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
