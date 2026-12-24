import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../support/app.ts';
import { CHANNELS, VALID_TOKEN } from '../support/fake-discord.ts';

test('saves the theme and restores it after a restart', async ({ driver }) => {
  let page = await driver.launch();
  await driver.setUp(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByText(/SQLite \d+\.\d+/)).toBeVisible();
  await page.getByLabel('Claro').click();
  await expect(page.getByLabel('Claro')).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await driver.close();
  expect(existsSync(join(driver.userData, 'fn-messagebot.db'))).toBe(true);

  page = await driver.launch();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('isolates the renderer and rejects invalid input', async ({ driver }) => {
  const page = await driver.launch();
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
      'searchMembers',
      'getMember',
      'loadDraft',
      'saveDraft',
      'addAsset',
      'sendMessage',
      'listTemplates',
      'getTemplate',
      'createTemplate',
      'renameTemplate',
      'saveTemplate',
      'duplicateTemplate',
      'deleteTemplate',
      'exportTemplates',
      'importTemplates',
      'onConnectionChange',
      'onCatalogChange',
    ],
  ]);
  await expect(page.evaluate('window.api.setTheme("azul")')).rejects.toThrow('Datos no válidos');
});

test('blocks inline scripts, remote requests and navigation', async ({ driver }) => {
  const page = await driver.launch();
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

test('connects, remembers the token encrypted and shows the server', async ({ driver }) => {
  let page = await driver.launch();
  await page.getByLabel('Token del bot').fill('wrong.token.here');
  await page.getByRole('button', { name: 'Conectar' }).click();
  await expect(page.getByRole('alert')).toContainText('Discord no acepta este token');
  await driver.setUp(page);
  await expect(page.getByRole('status')).toHaveText('Conectado');
  await driver.close();

  for (const name of ['token.bin', 'fn-messagebot.log', 'fn-messagebot.db']) {
    expect(readFileSync(join(driver.userData, name)).includes(VALID_TOKEN)).toBe(false);
  }

  page = await driver.launch();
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

test('explains connection problems and forgets the token', async ({ driver }) => {
  let page = await driver.launch();
  await page.screenshot({ path: 'test-results/setup.png' });
  await driver.setUp(page);
  await driver.close();

  driver.discord.failWith = 503;
  page = await driver.launch();
  await expect(page.getByRole('status')).toHaveText('Discord no responde');
  driver.discord.failWith = undefined;
  await page.getByRole('button', { name: 'Reintentar ahora' }).click();
  await expect(page.getByRole('status')).toHaveText('Conectado');

  driver.discord.validTokens.clear();
  driver.discord.closeSockets(4004);
  await expect(page.getByRole('status')).toHaveText('Token no válido');

  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Desconectar y olvidar el token' }).click();
  await page.getByRole('button', { name: 'Olvidar token' }).click();
  await expect(page.getByRole('heading', { name: 'Conecta tu bot' })).toBeVisible();
  expect(existsSync(join(driver.userData, 'token.bin'))).toBe(false);
});
