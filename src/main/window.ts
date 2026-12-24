import { join } from 'node:path';
import { BrowserWindow, shell } from 'electron';
import type { Theme } from '../shared/app.ts';
import { hasOrigin, isWebUrl } from './security.ts';

export function createMainWindow(url: string, origin: string, theme: Theme): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: theme === 'dark' ? '#14171c' : '#f6f7f9',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  window.once('ready-to-show', () => {
    window.show();
  });
  window.webContents.on('will-navigate', (event) => {
    if (!hasOrigin(event.url, origin)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isWebUrl(target)) void shell.openExternal(target);
    return { action: 'deny' };
  });

  void window.loadURL(url);
  return window;
}
