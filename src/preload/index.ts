import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, PUSH, type AppApi } from '../shared/ipc.ts';

function invoke<K extends keyof typeof IPC>(name: K) {
  return (...args: Parameters<AppApi[K]>) =>
    ipcRenderer.invoke(IPC[name], ...args) as ReturnType<AppApi[K]>;
}

function subscribe(channel: string, listener: (payload: never) => void): () => void {
  const forward = (_event: IpcRendererEvent, payload: unknown) => {
    listener(payload as never);
  };
  ipcRenderer.on(channel, forward);
  return () => {
    ipcRenderer.off(channel, forward);
  };
}

const api: AppApi = {
  getAppInfo: invoke('getAppInfo'),
  setTheme: invoke('setTheme'),
  getDestination: invoke('getDestination'),
  setDestination: invoke('setDestination'),
  getConnection: invoke('getConnection'),
  connect: invoke('connect'),
  retryConnection: invoke('retryConnection'),
  forgetToken: invoke('forgetToken'),
  listGuilds: invoke('listGuilds'),
  getCatalog: invoke('getCatalog'),
  searchMembers: invoke('searchMembers'),
  getMember: invoke('getMember'),
  loadDraft: invoke('loadDraft'),
  saveDraft: invoke('saveDraft'),
  addAsset: invoke('addAsset'),
  sendMessage: invoke('sendMessage'),
  listTemplates: invoke('listTemplates'),
  getTemplate: invoke('getTemplate'),
  createTemplate: invoke('createTemplate'),
  renameTemplate: invoke('renameTemplate'),
  saveTemplate: invoke('saveTemplate'),
  duplicateTemplate: invoke('duplicateTemplate'),
  deleteTemplate: invoke('deleteTemplate'),
  exportTemplates: invoke('exportTemplates'),
  importTemplates: invoke('importTemplates'),
  onConnectionChange: (listener) => subscribe(PUSH.connection, listener),
  onCatalogChange: (listener) => subscribe(PUSH.catalog, listener),
};

contextBridge.exposeInMainWorld('api', api);
