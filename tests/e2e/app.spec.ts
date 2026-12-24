import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { CHANNELS, FakeDiscord, VALID_TOKEN } from '../support/fake-discord.ts';

let userData: string;
let app: ElectronApplication | undefined;
let discord: FakeDiscord;

async function launch(): Promise<Page> {
  app = await _electron.launch({
    args: ['.', `--user-data-dir=${userData}`],
    env: { ...(process.env as Record<string, string>), FN_DISCORD_API: discord.apiUrl },
  });
  return app.firstWindow();
}

async function setUp(page: Page): Promise<void> {
  await page.getByLabel('Token del bot').fill(VALID_TOKEN);
  await page.getByRole('button', { name: 'Conectar' }).click();
  await page.getByLabel('Canal de pruebas').selectOption(CHANNELS.tests);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Editor' })).toBeVisible();
}

async function close(): Promise<void> {
  await app?.close();
  app = undefined;
}

test.beforeEach(async () => {
  discord = new FakeDiscord();
  await discord.start();
  userData = mkdtempSync(join(tmpdir(), 'fn-e2e-'));
});
test.afterEach(async () => {
  await close();
  await discord.stop();
  rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test('saves the theme and restores it after a restart', async () => {
  let page = await launch();
  await setUp(page);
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
  await expect(page.getByRole('heading', { name: 'Conecta tu bot' })).toBeVisible();

  expect(await page.evaluate('[typeof require, typeof process, Object.keys(window.api)]')).toEqual([
    'undefined',
    'undefined',
    [
      'getAppInfo',
      'setTheme',
      'getDestination',
      'setDestination',
      'getConnection',
      'connect',
      'retryConnection',
      'forgetToken',
      'listGuilds',
      'getCatalog',
      'onConnectionChange',
      'onCatalogChange',
    ],
  ]);
  await expect(page.evaluate('window.api.setTheme("azul")')).rejects.toThrow('Datos no válidos');
});

test('blocks inline scripts, remote requests and navigation', async () => {
  const page = await launch();
  await expect(page.getByRole('heading', { name: 'Conecta tu bot' })).toBeVisible();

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

test('connects, remembers the token encrypted and shows the server', async () => {
  let page = await launch();
  await page.getByLabel('Token del bot').fill('wrong.token.here');
  await page.getByRole('button', { name: 'Conectar' }).click();
  await expect(page.getByRole('alert')).toContainText('Discord no acepta este token');
  await setUp(page);
  await expect(page.getByRole('status')).toHaveText('Conectado');
  await close();

  for (const name of ['token.bin', 'fn-messagebot.log', 'fn-messagebot.db']) {
    expect(readFileSync(join(userData, name)).includes(VALID_TOKEN)).toBe(false);
  }

  page = await launch();
  await expect(page.getByRole('status')).toHaveText('Conectado');
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByText('Conectado como Bot simulado')).toBeVisible();
  await page.getByText('Canales (4)').click();
  await page.getByText('Roles (2)').click();
  await expect(page.getByText('normas · Falta: Enviar mensajes')).toBeVisible();
  await page.screenshot({ path: 'test-results/settings.png', fullPage: true });
  await page.getByLabel('Canal de pruebas').selectOption(CHANNELS.readOnly);
  await expect(page.getByRole('alert')).toContainText('Enviar mensajes');
});

test('explains connection problems and forgets the token', async () => {
  let page = await launch();
  await page.screenshot({ path: 'test-results/setup.png' });
  await setUp(page);
  await close();

  discord.failWith = 503;
  page = await launch();
  await expect(page.getByRole('status')).toHaveText('Discord no responde');
  discord.failWith = undefined;
  await page.getByRole('button', { name: 'Reintentar ahora' }).click();
  await expect(page.getByRole('status')).toHaveText('Conectado');

  discord.validTokens.clear();
  discord.closeSockets(4004);
  await expect(page.getByRole('status')).toHaveText('Token no válido');

  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Desconectar y olvidar el token' }).click();
  await page.getByRole('button', { name: 'Olvidar token' }).click();
  await expect(page.getByRole('heading', { name: 'Conecta tu bot' })).toBeVisible();
  expect(existsSync(join(userData, 'token.bin'))).toBe(false);
});
