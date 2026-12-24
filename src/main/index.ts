import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  dialog,
  Menu,
  net,
  powerMonitor,
  protocol,
  safeStorage,
  session,
  type BrowserWindow,
} from 'electron';
import { z } from 'zod';
import { themeSchema, type AppInfo } from '../shared/app.ts';
import {
  destinationSchema,
  memberLookupSchema,
  memberSearchSchema,
  snowflakeSchema,
} from '../shared/discord.ts';
import { IPC, PUSH } from '../shared/ipc.ts';
import { LIMITS } from '../shared/limits.ts';
import { messageDraftSchema } from '../shared/message.ts';
import { sendRequestSchema } from '../shared/sending.ts';
import {
  newTemplateSchema,
  renameTemplateSchema,
  saveTemplateSchema,
  templateIdSchema,
  type TransferResult,
} from '../shared/templates.ts';
import { ConnectionManager } from './discord/connection.ts';
import { createGateway } from './discord/gateway.ts';
import { MessageSender } from './discord/sender.ts';
import { createHandle } from './ipc/register.ts';
import { createLogger } from './logger.ts';
import {
  APP_ORIGIN,
  APP_SCHEME,
  contentSecurityPolicy,
  hasOrigin,
  parseAssetUrl,
  resolveBundledFile,
} from './security.ts';
import { AssetStore } from './storage/assets.ts';
import { DraftStore } from './storage/drafts.ts';
import { openDatabase, schemaVersion, sqliteVersion } from './storage/database.ts';
import { SentMessageStore } from './storage/sent-messages.ts';
import { SettingsStore } from './storage/settings.ts';
import { TokenVault } from './storage/token-vault.ts';
import { TemplateStore } from './storage/templates.ts';
import { exampleTemplates } from './templates/examples.ts';
import { TemplateTransfer } from './templates/transfer.ts';
import { createMainWindow } from './window.ts';

// The development server is never honoured in a packaged build.
const devUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL'];
const startUrl = devUrl ?? `${APP_ORIGIN}/`;
const trustedOrigin = devUrl ? new URL(devUrl).origin : APP_ORIGIN;

// Lets the tests replace Discord with a local server. Ignored in a packaged build.
const discordApiUrl = app.isPackaged ? undefined : process.env['FN_DISCORD_API'];

let mainWindow: BrowserWindow | undefined;

async function serveFile(path: string, contentType?: string): Promise<Response> {
  try {
    const response = await net.fetch(pathToFileURL(path).href);
    const headers = new Headers(response.headers);
    if (contentType) headers.set('Content-Type', contentType);
    headers.set('X-Content-Type-Options', 'nosniff');
    if (!headers.get('Content-Type')?.startsWith('text/html')) {
      return new Response(response.body, { status: response.status, headers });
    }
    const nonce = randomBytes(16).toString('base64');
    headers.set('Content-Security-Policy', contentSecurityPolicy(nonce));
    headers.delete('Content-Length');
    return new Response((await response.text()).replace('__CSP_NONCE__', nonce), { headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function serveAppScheme(assets: AssetStore): void {
  const root = join(import.meta.dirname, '../renderer');
  protocol.handle(APP_SCHEME, (request) => {
    const hash = parseAssetUrl(request.url);
    const mime = hash && assets.mime(hash);
    if (hash && mime?.startsWith('image/')) return serveFile(assets.path(hash), mime);
    const file = resolveBundledFile(root, request.url);
    return file ? serveFile(file) : new Response(null, { status: 404 });
  });
}

function push(channel: string, payload?: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function start(): void {
  const userData = app.getPath('userData');
  const db = openDatabase(join(userData, 'fn-messagebot.db'));
  const settings = new SettingsStore(db);
  const drafts = new DraftStore(db);
  const assets = new AssetStore(join(userData, 'assets'), db);
  const sentMessages = new SentMessageStore(db);
  const log = createLogger(join(userData, 'fn-messagebot.log'));
  const templates = new TemplateStore(db);
  if (settings.claimExamples()) templates.createAll(exampleTemplates());
  const transfer = new TemplateTransfer(templates, assets, log);
  let catalogTimer: NodeJS.Timeout | undefined;
  const connection = new ConnectionManager({
    createGateway: (events) => createGateway(events, discordApiUrl),
    vault: new TokenVault(join(userData, 'token.bin'), safeStorage),
    log,
    onStateChange: (state) => {
      push(PUSH.connection, state);
    },
    // Discord sends these in bursts, for example when channels are reordered.
    onCatalogChange: () => {
      clearTimeout(catalogTimer);
      catalogTimer = setTimeout(() => {
        push(PUSH.catalog);
      }, 200);
    },
  });
  const sender = new MessageSender({
    getCatalog: (guildId) => connection.getCatalog(guildId),
    getDestination: () => settings.getDestination(),
    post: (channelId, body, files) => connection.post(channelId, body, files),
    assetPath: (hash) => assets.path(hash),
    record: (message) => {
      sentMessages.add(message);
    },
    log,
  });
  app.on('will-quit', () => {
    clearTimeout(catalogTimer);
    connection.stop();
    db.close();
  });
  powerMonitor.on('resume', () => void connection.retry());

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

  handle(IPC.getDestination, z.undefined(), () => settings.getDestination());
  handle(IPC.setDestination, destinationSchema, (destination) => {
    const catalog = connection.getCatalog(destination.guildId);
    if (!catalog?.channels.some(({ id }) => id === destination.testChannelId)) {
      throw new Error('El canal no pertenece al servidor elegido.');
    }
    settings.setDestination(destination);
  });
  handle(IPC.getConnection, z.undefined(), () => connection.state);
  handle(IPC.connect, z.string().max(300), (token) => connection.connect(token));
  handle(IPC.retryConnection, z.undefined(), () => connection.retry());
  handle(IPC.forgetToken, z.undefined(), () => {
    connection.forgetToken();
  });
  handle(IPC.listGuilds, z.undefined(), () => connection.listGuilds());
  handle(IPC.getCatalog, snowflakeSchema, (guildId) => connection.getCatalog(guildId));

  handle(IPC.searchMembers, memberSearchSchema, ({ guildId, query }) =>
    connection.searchMembers(guildId, query),
  );
  handle(IPC.getMember, memberLookupSchema, ({ guildId, userId }) =>
    connection.getMember(guildId, userId),
  );
  handle(IPC.loadDraft, z.undefined(), () => drafts.load());
  handle(IPC.saveDraft, messageDraftSchema, (draft) => {
    drafts.save(draft);
  });
  handle(
    IPC.addAsset,
    z.object({
      name: z.string().min(1).max(1000),
      data: z.instanceof(Uint8Array).refine(({ byteLength }) => byteLength <= LIMITS.fileBytes),
    }),
    ({ name, data }) => assets.add(name, data),
  );

  handle(IPC.sendMessage, sendRequestSchema, (request) => sender.send(request));

  handle(IPC.listTemplates, z.undefined(), () => templates.list());
  handle(IPC.getTemplate, templateIdSchema, (id) => templates.get(id));
  handle(IPC.createTemplate, newTemplateSchema, (template) => templates.create(template));
  handle(IPC.renameTemplate, renameTemplateSchema, (change) => {
    templates.rename(change);
  });
  handle(IPC.saveTemplate, saveTemplateSchema, (change) => {
    templates.save(change);
  });
  handle(IPC.duplicateTemplate, templateIdSchema, (id) => {
    templates.duplicate(id);
  });
  handle(IPC.deleteTemplate, templateIdSchema, (id) => {
    templates.remove(id);
  });
  const cancelled: TransferResult = { status: 'cancelled' };
  handle(IPC.exportTemplates, z.array(templateIdSchema).min(1).max(1000), (ids) =>
    mainWindow ? transfer.export(mainWindow, ids) : cancelled,
  );
  handle(IPC.importTemplates, z.undefined(), () =>
    mainWindow ? transfer.import(mainWindow) : cancelled,
  );

  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  serveAppScheme(assets);
  if (app.isPackaged) Menu.setApplicationMenu(null);
  mainWindow = createMainWindow(startUrl, trustedOrigin, settings.getTheme());
  void connection.start();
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
