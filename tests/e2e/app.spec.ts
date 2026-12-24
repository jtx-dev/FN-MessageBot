import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';

let userData: string;
let app: ElectronApplication | undefined;

async function launch(): Promise<Page> {
  app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] });
  return app.firstWindow();
}

async function close(): Promise<void> {
  await app?.close();
  app = undefined;
}

test.beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'fn-e2e-'));
});
test.afterEach(async () => {
  await close();
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test('saves the theme and restores it after a restart', async () => {
  let page = await launch();
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByText(/SQLite \d+\.\d+/)).toBeVisible();
  await page.getByLabel('Claro').click();
  await expect(page.getByLabel('Claro')).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await close();
  expect(existsSync(join(userData, 'fn-messagebot.db'))).toBe(true);

  page = await launch();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('isolates the renderer and rejects invalid input', async () => {
  const page = await launch();
  await expect(page.getByRole('heading', { name: 'Editor' })).toBeVisible();

  expect(await page.evaluate('[typeof require, typeof process, Object.keys(window.api)]')).toEqual([
    'undefined',
    'undefined',
    ['getAppInfo', 'setTheme'],
  ]);
  await expect(page.evaluate('window.api.setTheme("azul")')).rejects.toThrow('Datos no válidos');
});

test('blocks inline scripts, remote requests and navigation', async () => {
  const page = await launch();
  await expect(page.getByRole('heading', { name: 'Editor' })).toBeVisible();

  const violations = await page.evaluate(`new Promise((resolve) => {
    const seen = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      seen.push(event.effectiveDirective);
      if (seen.length === 2) resolve(seen.sort());
    });
    const script = document.createElement('script');
    script.textContent = 'window.injected = true';
    document.body.append(script);
    fetch('https://example.com/').catch(() => {});
  })`);
  expect(violations).toEqual(['connect-src', 'script-src-elem']);
  expect(await page.evaluate('window.injected')).toBeUndefined();

  await page.evaluate('void (location.href = "https://example.com/")');
  await page.waitForTimeout(500);
  expect(page.url()).toBe('app://bundle/');
});
