import { CHANNELS, MEMBER_ID, ROLE_ID } from '../support/fake-discord.ts';
import { expect, suggestions, test } from '../support/app.ts';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4GBgYEBAA0FAwH8n3nBAAAAAElFTkSuQmCC',
  'base64',
);
const image = { name: 'cartel.png', mimeType: 'image/png', buffer: PNG };

test('composes a complete message and restores it after a restart', async ({ driver }) => {
  test.setTimeout(45_000);
  let page = await driver.launch();
  await driver.setUp(page);
  const preview = page.getByTestId('preview');
  const message = page.getByRole('textbox', { name: 'Mensaje', exact: true });

  await message.click();
  await page.keyboard.press('Control+b');
  await page.keyboard.type('Torneo');
  await page.keyboard.press('Control+b');
  await expect(preview.locator('strong', { hasText: 'Torneo' })).toBeVisible();

  for (const [typed, choice] of [
    [' @jug', '@Jugadores'],
    ['@an', '@Ana TFT'],
    ['#prue', '#bot-pruebas'],
    [':trofeo', '🏆'],
  ] as const) {
    await page.keyboard.type(typed);
    await suggestions(page).filter({ hasText: choice }).first().click();
  }
  await expect(preview.locator('.dc-mention')).toHaveText([
    '@Jugadores',
    '@Ana TFT',
    '#bot-pruebas',
  ]);
  await expect(preview).toContainText('🏆');
  // The raw IDs are stored, but the editor shows names.
  await expect(message).toContainText('@Jugadores');
  await expect(message).not.toContainText(ROLE_ID);

  await page.getByRole('button', { name: 'Añadir embed' }).click();
  await expect(
    page.getByText('Embed 1: está vacío. Añade texto o una imagen.').first(),
  ).toBeVisible();
  await page.getByLabel('Color hexadecimal').fill('#d64550');
  await page.getByLabel('Título', { exact: true }).fill('Copa Zenshin');
  await page.getByRole('textbox', { name: 'Descripción' }).click();
  await page.keyboard.type('Inscripciones ||secretas||');
  await page.getByRole('button', { name: 'Añadir campo' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Premio');
  await page.getByRole('textbox', { name: 'Valor' }).click();
  await page.keyboard.type('Gloria');
  await page.getByLabel('Elegir').first().setInputFiles(image);

  const embed = preview.locator('.dc-embed');
  await expect(embed).toHaveCSS('border-left-color', 'rgb(214, 69, 80)');
  await expect(embed).toContainText('Copa Zenshin');
  await expect(embed.getByRole('button', { name: 'Mostrar spoiler' })).toBeVisible();
  const picture = embed.getByRole('img', { name: 'Imagen del embed' });
  await expect
    .poll(() =>
      picture.evaluate((element) => (element as unknown as { naturalWidth: number }).naturalWidth),
    )
    .toBe(1);

  await page.getByRole('button', { name: 'Añadir fila de botones' }).click();
  await page.getByLabel('Texto del botón').fill('Inscribirme');
  await page.getByLabel('Enlace del botón').fill('javascript:alert(1)');
  await expect(page.getByText(/escribe un enlace completo/).first()).toBeVisible();
  await page.getByLabel('Enlace del botón').fill('https://example.com/copa');
  await expect(page.getByText('Corrige esto antes de enviar')).toBeHidden();
  await expect(preview.locator('.dc-button')).toContainText('Inscribirme');
  expect(
    await page.evaluate(
      '(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)(document.querySelector("main"))',
    ),
  ).toBe(0);
  await page.screenshot({ path: 'test-results/editor.png' });

  // Closing right after typing must not lose anything.
  await page.getByLabel('Texto del botón').fill('Último cambio');
  await driver.close();

  page = await driver.launch();
  await expect(page.getByTestId('preview').locator('.dc-button')).toContainText('Último cambio');
  await expect(page.getByTestId('preview').locator('.dc-mention')).toHaveText([
    '@Jugadores',
    '@Ana TFT',
    '#bot-pruebas',
  ]);
  const saved = JSON.stringify(await page.evaluate('window.api.loadDraft()'));
  expect(saved).toContain('"content":"**Torneo** <@&');
  for (const text of [`<@&${ROLE_ID}>`, `<@${MEMBER_ID}>`, `<#${CHANNELS.tests}>`]) {
    expect(saved).toContain(text);
  }
  await page.getByRole('button', { name: 'Ver en claro' }).click();
  await page.screenshot({ path: 'test-results/editor-light.png' });
});

test('undoes a removal, duplicates and reorders embeds', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  await page.getByRole('button', { name: 'Añadir embed' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Uno');
  await page.getByRole('button', { name: 'Duplicar embed 1' }).click();
  await page.getByLabel('Título', { exact: true }).nth(1).fill('Dos');
  const titles = page.locator('.dc-title');
  await expect(titles).toHaveText(['Uno', 'Dos']);
  await page.getByRole('button', { name: 'Subir embed 2' }).click();
  await expect(titles).toHaveText(['Dos', 'Uno']);
  await page.getByRole('button', { name: 'Eliminar embed 1' }).click();
  await expect(titles).toHaveText(['Uno']);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(titles).toHaveText(['Dos', 'Uno']);
});

test('explains a refused member search and accepts an ID', async ({ driver }) => {
  driver.discord.denyMemberSearch = true;
  const page = await driver.launch();
  await driver.setUp(page);
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).click();
  await page.keyboard.type('@zz');
  await expect(suggestions(page).filter({ hasText: 'No se pueden buscar personas' })).toBeVisible();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(`@${MEMBER_ID}`);
  await suggestions(page).filter({ hasText: MEMBER_ID }).first().click();
  await expect(page.locator('.dc-mention')).toHaveText('@Ana TFT');
});

test('attaches files, hides spoilers and never runs HTML', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).click();
  await page.keyboard.type('<img src=x onerror="window.injected=1"> <b>hola</b>');
  await expect(page.getByTestId('preview')).toContainText('<b>hola</b>');

  await page
    .getByLabel('Añadir archivos')
    .setInputFiles([
      image,
      { name: 'reglas.txt', mimeType: 'text/plain', buffer: Buffer.from('Reglas') },
    ]);
  await page.getByLabel('Ocultar como spoiler').first().check();
  await expect(page.locator('.dc-file')).toContainText('reglas.txt');
  await page.locator('.dc-hidden-file').click();
  await expect(page.getByTestId('preview').getByRole('img', { name: 'cartel.png' })).toBeVisible();
  expect(await page.evaluate('window.injected')).toBeUndefined();
});
