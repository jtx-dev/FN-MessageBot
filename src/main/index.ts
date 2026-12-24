import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, dialog, Menu, net, protocol, session, type BrowserWindow } from 'electron';
import { z } from 'zod';
import { themeSchema, type AppInfo } from '../shared/app.ts';
import { IPC } from '../shared/ipc.ts';
import { createHandle } from './ipc/register.ts';
import {
  APP_ORIGIN,
  APP_SCHEME,
  CONTENT_SECURITY_POLICY,
  hasOrigin,
  resolveBundledFile,
} from './security.ts';
import { openDatabase, schemaVersion, sqliteVersion } from './storage/database.ts';
import { SettingsStore } from './storage/settings.ts';
import { createMainWindow } from './window.ts';

// The development server is never honoured in a packaged build.
const devUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL'];
const startUrl = devUrl ?? `${APP_ORIGIN}/`;
const trustedOrigin = devUrl ? new URL(devUrl).origin : APP_ORIGIN;

let mainWindow: BrowserWindow | undefined;

function serveBundledFiles(): void {
  const root = join(import.meta.dirname, '../renderer');
  protocol.handle(APP_SCHEME, async (request) => {
    const file = resolveBundledFile(root, request.url);
    if (!file) return new Response(null, { status: 404 });
    try {
      const response = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

function start(): void {
  const db = openDatabase(join(app.getPath('userData'), 'fn-messagebot.db'));
  app.on('will-quit', () => {
    db.close();
  });
  const settings = new SettingsStore(db);

  const handle = createHandle(trustedOrigin);
  handle(IPC.getAppInfo, z.undefined(), (): AppInfo => ({
    version: app.getVersion(),
    sqliteVersion: sqliteVersion(db),
    schemaVersion: schemaVersion(db),
    theme: settings.getTheme(),
  }));
  handle(IPC.setTheme, themeSchema, (theme) => {
    settings.setTheme(theme);
  });

  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  if (!devUrl) serveBundledFiles();
  if (app.isPackaged) Menu.setApplicationMenu(null);
  mainWindow = createMainWindow(startUrl, trustedOrigin, settings.getTheme());
}

protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });
    contents.on('will-redirect', (event) => {
      if (!hasOrigin(event.url, trustedOrigin)) event.preventDefault();
    });
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
  app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      dialog.showErrorBox(
        'FN-MessageBot no pudo iniciarse',
        error instanceof Error ? error.message : 'Error desconocido.',
      );
      app.exit(1);
    });
} else {
  app.quit();
}
