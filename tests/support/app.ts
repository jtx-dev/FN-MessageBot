import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { CHANNELS, FakeDiscord, VALID_TOKEN } from './fake-discord.ts';

export class AppDriver {
  readonly discord = new FakeDiscord();
  readonly userData = mkdtempSync(join(tmpdir(), 'fn-e2e-'));
  #app: ElectronApplication | undefined;

  async launch(): Promise<Page> {
    this.#app = await _electron.launch({
      args: ['.', `--user-data-dir=${this.userData}`],
      env: { ...(process.env as Record<string, string>), FN_DISCORD_API: this.discord.apiUrl },
    });
    const page = await this.#app.firstWindow();
    // The Playwright setting does not reach Electron windows.
    page.setDefaultTimeout(5_000);
    return page;
  }

  /** Answers the system file dialogs, which cannot be controlled from a test. */
  async answerFileDialogs(path: string): Promise<void> {
    await this.#app?.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, path);
  }

  async close(): Promise<void> {
    await this.#app?.close();
    this.#app = undefined;
  }

  async setUp(page: Page): Promise<void> {
    await page.getByLabel('Token del bot').fill(VALID_TOKEN);
    await page.getByRole('button', { name: 'Conectar' }).click();
    await page.getByLabel('Canal de pruebas').selectOption(CHANNELS.tests);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { name: 'Editor' })).toBeVisible();
  }
}

/** The suggestions of the text editor, apart from the options of any dropdown. */
export const suggestions = (page: Page) =>
  page.locator('.cm-tooltip-autocomplete').getByRole('option');

export const test = base.extend<{ driver: AppDriver }>({
  // Playwright requires the destructuring pattern even when it is empty.
  // eslint-disable-next-line no-empty-pattern
  driver: async ({}, use) => {
    const driver = new AppDriver();
    await driver.discord.start();
    await use(driver);
    await driver.close();
    await driver.discord.stop();
    rmSync(driver.userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  },
});
export { expect };
