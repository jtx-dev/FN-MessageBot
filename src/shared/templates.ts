import { z } from 'zod';
import { messageDraftSchema } from './message.ts';

export const templateIdSchema = z.uuid();
const name = z.string().trim().min(1).max(100);
/** Empty when the template is not in any folder. */
const folder = z.string().trim().max(60);

export const newTemplateSchema = z.object({ name, folder, draft: messageDraftSchema });
export type NewTemplate = z.infer<typeof newTemplateSchema>;

export const renameTemplateSchema = z.object({ id: templateIdSchema, name, folder });
export type RenameTemplate = z.infer<typeof renameTemplateSchema>;

export const saveTemplateSchema = z.object({ id: templateIdSchema, draft: messageDraftSchema });
export type SaveTemplate = z.infer<typeof saveTemplateSchema>;

export interface TemplateSummary {
  id: string;
  name: string;
  folder: string;
  /** Beginning of the text, to recognise and search it. */
  excerpt: string;
  updatedAt: number;
}

export type TransferResult =
  | { status: 'done'; count: number }
  | { status: 'cancelled' }
  | { status: 'failed'; reason: 'invalid-file' | 'too-large' | 'missing-file' | 'disk' };
