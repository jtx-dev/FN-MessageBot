import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { messageDraftSchema, type MessageDraft } from '../../shared/message.ts';
import type {
  NewTemplate,
  RenameTemplate,
  SaveTemplate,
  TemplateSummary,
} from '../../shared/templates.ts';

const EXCERPT_LENGTH = 200;

function excerpt({ content, embeds }: MessageDraft): string {
  const texts = [content, ...embeds.flatMap(({ title, description }) => [title, description])];
  return texts.filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, EXCERPT_LENGTH);
}

export class TemplateStore {
  readonly #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  list(): TemplateSummary[] {
    return this.#db
      .prepare('SELECT id, name, folder, excerpt, updated_at AS updatedAt FROM templates')
      .all()
      .map((row) => ({ ...row }) as unknown as TemplateSummary)
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  }

  get(id: string): NewTemplate | null {
    const row = this.#db.prepare('SELECT name, folder, draft FROM templates WHERE id = ?').get(id);
    if (!row) return null;
    return {
      name: row['name'] as string,
      folder: row['folder'] as string,
      draft: messageDraftSchema.parse(JSON.parse(row['draft'] as string)),
    };
  }

  create({ name, folder, draft }: NewTemplate): string {
    const id = randomUUID();
    this.#db
      .prepare(
        'INSERT INTO templates (id, name, folder, draft, excerpt, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(id, name, folder, JSON.stringify(draft), excerpt(draft), Date.now());
    return id;
  }

  /** Adds all of them or none. */
  createAll(templates: NewTemplate[]): void {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      for (const template of templates) this.create(template);
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  rename({ id, name, folder }: RenameTemplate): void {
    const { changes } = this.#db
      .prepare('UPDATE templates SET name = ?, folder = ? WHERE id = ?')
      .run(name, folder, id);
    if (changes === 0) throw new Error('La plantilla ya no existe.');
  }

  save({ id, draft }: SaveTemplate): void {
    const { changes } = this.#db
      .prepare('UPDATE templates SET draft = ?, excerpt = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(draft), excerpt(draft), Date.now(), id);
    if (changes === 0) throw new Error('La plantilla ya no existe.');
  }

  duplicate(id: string): void {
    const template = this.get(id);
    if (!template) throw new Error('La plantilla ya no existe.');
    this.create({ ...template, name: `${template.name.slice(0, 90)} (copia)` });
  }

  remove(id: string): void {
    this.#db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  }
}
