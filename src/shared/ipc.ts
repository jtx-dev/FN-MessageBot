import type { AppInfo, Theme } from './app.ts';
import type {
  ConnectionState,
  ConnectResult,
  Destination,
  GuildCatalog,
  GuildSummary,
  MemberSummary,
} from './discord.ts';
import type { Asset, MessageDraft } from './message.ts';
import type {
  NewTemplate,
  RenameTemplate,
  SaveTemplate,
  TemplateSummary,
  TransferResult,
} from './templates.ts';
import type { SendRequest, SendResult } from './sending.ts';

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
  searchMembers: 'discord:search-members',
  getMember: 'discord:get-member',
  loadDraft: 'draft:load',
  saveDraft: 'draft:save',
  addAsset: 'assets:add',
  sendMessage: 'message:send',
  listTemplates: 'templates:list',
  getTemplate: 'templates:get',
  createTemplate: 'templates:create',
  renameTemplate: 'templates:rename',
  saveTemplate: 'templates:save',
  duplicateTemplate: 'templates:duplicate',
  deleteTemplate: 'templates:delete',
  exportTemplates: 'templates:export',
  importTemplates: 'templates:import',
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
  /** Null means that Discord refused the search. */
  searchMembers(input: { guildId: string; query: string }): Promise<MemberSummary[] | null>;
  getMember(input: { guildId: string; userId: string }): Promise<MemberSummary | null>;
  loadDraft(): Promise<MessageDraft | null>;
  saveDraft(draft: MessageDraft): Promise<void>;
  sendMessage(request: SendRequest): Promise<SendResult>;
  listTemplates(): Promise<TemplateSummary[]>;
  getTemplate(id: string): Promise<NewTemplate | null>;
  /** Returns the ID of the new template. */
  createTemplate(template: NewTemplate): Promise<string>;
  renameTemplate(change: RenameTemplate): Promise<void>;
  saveTemplate(change: SaveTemplate): Promise<void>;
  duplicateTemplate(id: string): Promise<void>;
  deleteTemplate(id: string): Promise<void>;
  exportTemplates(ids: string[]): Promise<TransferResult>;
  importTemplates(): Promise<TransferResult>;
  addAsset(file: { name: string; data: Uint8Array }): Promise<Asset>;
  onConnectionChange(listener: (state: ConnectionState) => void): () => void;
  onCatalogChange(listener: () => void): () => void;
}
