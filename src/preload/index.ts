import { contextBridge, ipcRenderer } from 'electron';
import type { AppInfo } from '../shared/app.ts';
import { IPC, type AppApi } from '../shared/ipc.ts';

const api: AppApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.getAppInfo) as Promise<AppInfo>,
  setTheme: (theme) => ipcRenderer.invoke(IPC.setTheme, theme) as Promise<void>,
};

contextBridge.exposeInMainWorld('api', api);
