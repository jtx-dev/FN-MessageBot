import type { AppInfo, Theme } from './app.ts';

/** Kept free of runtime dependencies because the sandboxed preload imports it. */
export const IPC = {
  getAppInfo: 'app:get-info',
  setTheme: 'settings:set-theme',
} as const;

/** The only surface the renderer can reach. */
export interface AppApi {
  getAppInfo(): Promise<AppInfo>;
  setTheme(theme: Theme): Promise<void>;
}
