import { readFile, stat, writeFile } from 'node:fs/promises';
import { dialog, type BrowserWindow, type FileFilter } from 'electron';
import type { TransferResult } from '../../shared/templates.ts';
import type { Log } from '../logger.ts';
import type { AssetStore } from '../storage/assets.ts';
import type { TemplateStore } from '../storage/templates.ts';
import { createPackage, MAX_PACKAGE_BYTES, PackageError, readPackage } from './package-file.ts';

const FILTERS: FileFilter[] = [
  { name: 'Plantillas de FN-MessageBot', extensions: ['fnplantillas'] },
];

function failure(error: unknown, log: Log): TransferResult {
  const reason = error instanceof PackageError ? error.reason : 'disk';
  log('template-transfer-failed', reason);
  return { status: 'failed', reason };
}

/** The paths always come from the system dialogs, never from the interface. */
export class TemplateTransfer {
  readonly #templates: TemplateStore;
  readonly #assets: AssetStore;
  readonly #log: Log;

  constructor(templates: TemplateStore, assets: AssetStore, log: Log) {
    this.#templates = templates;
    this.#assets = assets;
    this.#log = log;
  }

  async export(window: BrowserWindow, ids: string[]): Promise<TransferResult> {
    const templates = ids
      .map((id) => this.#templates.get(id))
      .filter((template) => template !== null);
    const name = templates.length === 1 ? templates[0]?.name : 'plantillas';
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      defaultPath: `${(name ?? 'plantilla').replace(/[<>:"/\\|?*]/g, '_')}.fnplantillas`,
      filters: FILTERS,
    });
    if (canceled || !filePath) return { status: 'cancelled' };
    try {
      await writeFile(filePath, await createPackage(templates, (hash) => this.#assets.path(hash)));
      return { status: 'done', count: templates.length };
    } catch (error) {
      return failure(error, this.#log);
    }
  }

  async import(window: BrowserWindow): Promise<TransferResult> {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      properties: ['openFile'],
      filters: FILTERS,
    });
    const [path] = filePaths;
    if (canceled || !path) return { status: 'cancelled' };
    try {
      if ((await stat(path)).size > MAX_PACKAGE_BYTES * 1.1) throw new PackageError('too-large');
      const templates = readPackage(await readFile(path, 'utf8'), this.#assets);
      this.#templates.createAll(templates);
      return { status: 'done', count: templates.length };
    } catch (error) {
      return failure(error, this.#log);
    }
  }
}
