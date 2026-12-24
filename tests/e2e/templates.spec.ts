import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../support/app.ts';

test('saves, reopens, edits, exports and imports a template', async ({ driver }) => {
  const page = await driver.launch();
  await driver.setUp(page);
  const message = page.getByRole('textbox', { name: 'Mensaje', exact: true });
  const preview = page.getByTestId('preview');
  const section = (name: string) => page.getByRole('navigation').getByRole('button', { name });
  const row = (name: string) => page.getByRole('listitem', { name, exact: true });

  await message.click();
  await page.keyboard.insertText('Primera versión');
  await page.getByRole('button', { name: 'Guardar como plantilla…' }).click();
  await page.getByLabel('Nombre de la plantilla').fill('Aviso semanal');
  await page.getByLabel('Carpeta (opcional)').fill('Avisos');
  await page.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(page.getByText('Plantilla «Aviso semanal» guardada.')).toBeVisible();

  await message.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('Segunda versión');
  await page.getByRole('button', { name: 'Guardar en «Aviso semanal»' }).click();
  await expect(page.getByText('Cambios guardados en «Aviso semanal».')).toBeVisible();

  // Opening another template can be undone, and the link to the first one comes back.
  await section('Plantillas').click();
  await expect(page.getByRole('region', { name: 'Ejemplos' }).getByRole('listitem')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/templates.png' });
  await row('Torneo').getByRole('button', { name: 'Usar' }).click();
  await expect(preview).toContainText('¡Inscripciones abiertas!');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(preview).toContainText('Segunda versión');
  await expect(page.getByRole('button', { name: 'Guardar en «Aviso semanal»' })).toBeVisible();

  await section('Plantillas').click();
  await page.getByLabel('Buscar plantillas').fill('segunda version');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await driver.answerFileDialogs(join(driver.userData, 'aviso.fnplantillas'));
  await row('Aviso semanal').getByRole('button', { name: 'Exportar' }).click();
  await expect(page.getByText('Exportación terminada: 1 plantilla.')).toBeVisible();

  await row('Aviso semanal').getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(page.getByText('Ninguna plantilla coincide')).toBeVisible();
  await page.getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Importación terminada: 1 plantilla.')).toBeVisible();

  await row('Aviso semanal').getByRole('button', { name: 'Duplicar' }).click();
  await row('Aviso semanal (copia)').getByRole('button', { name: 'Renombrar' }).click();
  await page.getByLabel('Nombre de la plantilla').fill('Aviso mensual');
  await page.getByRole('button', { name: 'Guardar plantilla' }).click();
  await row('Aviso mensual').getByRole('button', { name: 'Usar' }).click();
  await expect(preview).toContainText('Segunda versión');

  const damaged = join(driver.userData, 'mal.fnplantillas');
  writeFileSync(damaged, '{"format":"otro"}');
  await driver.answerFileDialogs(damaged);
  await section('Plantillas').click();
  await page.getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByRole('alert')).toContainText('No se importó nada');
});
