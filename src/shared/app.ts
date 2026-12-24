import { z } from 'zod';

export const themeSchema = z.enum(['dark', 'light']);
export type Theme = z.infer<typeof themeSchema>;

export interface AppInfo {
  version: string;
  sqliteVersion: string;
  schemaVersion: number;
  theme: Theme;
}
