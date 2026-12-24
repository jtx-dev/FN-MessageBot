import type { AppInfo, Theme } from './app.ts';
import type {
  ConnectionState,
  ConnectResult,
  Destination,
  GuildCatalog,
  GuildSummary,
} from './discord.ts';

/** Kept free of runtime dependencies because the sandboxed preload imports it. */
export const IPC = {
  getAppInfo: 'app:get-info',
  setTheme: 'settings:set-theme',
  getDestination: 'settings:get-destination',
  setDestination: 'settings:set-destination',
  getConnection: 'discord:get-connection',
  connect: 'discord:connect',
  retryConnection: 'discord:retry',
  forgetToken: 'discord:forget-token',
  listGuilds: 'discord:list-guilds',
  getCatalog: 'discord:get-catalog',
} as const;

/** Messages pushed from the main process. */
export const PUSH = {
  connection: 'push:connection',
  catalog: 'push:catalog',
} as const;

/** The only surface the renderer can reach. The token goes in and never comes back. */
export interface AppApi {
  getAppInfo(): Promise<AppInfo>;
  setTheme(theme: Theme): Promise<void>;
  getDestination(): Promise<Destination | null>;
  setDestination(destination: Destination): Promise<void>;
  getConnection(): Promise<ConnectionState>;
  connect(token: string): Promise<ConnectResult>;
  retryConnection(): Promise<void>;
  forgetToken(): Promise<void>;
  listGuilds(): Promise<GuildSummary[]>;
  getCatalog(guildId: string): Promise<GuildCatalog | null>;
  onConnectionChange(listener: (state: ConnectionState) => void): () => void;
  onCatalogChange(listener: () => void): () => void;
}
