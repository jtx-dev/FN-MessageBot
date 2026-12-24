import type { Page } from '@playwright/test';
import { CHANNELS, MEMBER_ID, ROLE_ID } from '../support/fake-discord.ts';
import { expect, test } from '../support/app.ts';

async function write(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).click();
  await page.keyboard.insertText(text);
}

const live = (page: Page) => page.getByRole('button', { name: 'Enviar…' });

test('tests first, then publishes notifying only the approved mentions', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  await expect(page.getByRole('button', { name: 'Enviar a pruebas' })).toBeDisabled();
  await write(page, `Hola <@&${ROLE_ID}> <@${MEMBER_ID}> @everyone`);

  await page.getByRole('button', { name: 'Enviar a pruebas' }).click();
  await expect(page.getByText('Enviado al canal de pruebas, sin avisar a nadie.')).toBeVisible();

  await expect(live(page)).toBeDisabled();
  await page.getByLabel('Canal', { exact: true }).selectOption(CHANNELS.news);
  await live(page).click();
  const dialog = page.getByRole('dialog', { name: 'Enviar a #anuncios' });
  await expect(dialog.getByLabel('Rol @Jugadores')).toBeChecked();
  await expect(dialog.getByLabel('Avisar a @everyone')).not.toBeChecked();
  await dialog.getByLabel('@Ana TFT').uncheck();
  await page.screenshot({ path: 'test-results/confirm.png' });
  await dialog.getByRole('button', { name: 'Enviar ahora' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('link', { name: 'Ver en Discord' })).toBeVisible();

  const silent = { parse: [], users: [], roles: [] };
  expect(driver.discord.messages).toMatchObject([
    { channelId: CHANNELS.tests, body: { allowed_mentions: silent } },
    { channelId: CHANNELS.news, body: { allowed_mentions: { ...silent, roles: [ROLE_ID] } } },
  ]);
});

test('only notifies @everyone after the extra confirmation', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  await write(page, '@everyone');
  await page.getByLabel('Canal', { exact: true }).selectOption(CHANNELS.news);
  await live(page).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(driver.discord.messages).toHaveLength(0);

  await live(page).click();
  await page.getByLabel('Avisar a @everyone').check();
  await page.getByRole('button', { name: 'Enviar ahora' }).dblclick();
  await expect(page.getByText('Enviado.')).toBeVisible();
  expect(driver.discord.messages).toMatchObject([
    { body: { allowed_mentions: { parse: ['everyone'] } } },
  ]);
});

test('explains failures and reuses the nonce when retrying', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  await write(page, 'Hola');
  const channel = page.getByLabel('Canal', { exact: true });
  await channel.selectOption(CHANNELS.readOnly);
  await expect(page.getByRole('alert')).toContainText('Enviar mensajes');
  await expect(live(page)).toBeDisabled();

  await channel.selectOption(CHANNELS.news);
  driver.discord.postOutcomes.push({ status: 403, code: 50013 });
  await live(page).click();
  await page.getByRole('button', { name: 'Enviar ahora' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('faltan permisos');
  await page.getByRole('button', { name: 'Enviar ahora' }).click();
  await expect(page.getByText('Enviado.')).toBeVisible();

  // Sending the same text again on purpose is a new message.
  await live(page).click();
  await page.getByRole('button', { name: 'Enviar ahora' }).click();
  await expect.poll(() => driver.discord.messages.length).toBe(2);
  const [first, second] = driver.discord.messages.map(({ body }) => body.nonce);
  expect(first).not.toBe(second);
});
