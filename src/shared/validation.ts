import { LIMITS } from './limits.ts';
import {
  draftFiles,
  embedLength,
  isEmbedEmpty,
  type Embed,
  type Image,
  type MessageDraft,
} from './message.ts';

export interface Problem {
  /** Points at the control to fix, for example `embeds.<id>.title`. */
  path: string;
  message: string;
}

export function hasProtocol(value: string, ...protocols: string[]): boolean {
  return URL.canParse(value) && protocols.includes(new URL(value).protocol);
}

export function findProblems(draft: MessageDraft): Problem[] {
  const problems: Problem[] = [];
  const add = (path: string, message: string) => problems.push({ path, message });
  const limit = (path: string, label: string, value: string, max: number) => {
    if (value.length > max) {
      add(
        path,
        `${label}: sobran ${String(value.length - max)} caracteres (máximo ${String(max)}).`,
      );
    }
  };
  const webUrl = (path: string, label: string, value: string) => {
    if (value && !hasProtocol(value, 'http:', 'https:')) {
      add(path, `${label}: escribe un enlace completo que empiece por https://`);
    }
  };
  const image = (path: string, label: string, value: Image | null) => {
    if (value?.kind === 'url' && !hasProtocol(value.url, 'https:')) {
      add(path, `${label}: escribe un enlace que empiece por https://`);
    }
    if (value?.kind === 'file' && !value.asset.mime.startsWith('image/')) {
      add(path, `${label}: el archivo no es una imagen compatible.`);
    }
  };

  const checkEmbed = (embed: Embed, index: number) => {
    const path = `embeds.${embed.id}`;
    const name = `Embed ${String(index + 1)}`;
    if (isEmbedEmpty(embed)) add(path, `${name}: está vacío. Añade texto o una imagen.`);
    limit(`${path}.title`, `${name}, título`, embed.title, LIMITS.title);
    webUrl(`${path}.url`, `${name}, enlace del título`, embed.url);
    if (embed.url && !embed.title.trim()) {
      add(`${path}.title`, `${name}: el enlace necesita un título.`);
    }
    limit(`${path}.description`, `${name}, descripción`, embed.description, LIMITS.description);
    limit(`${path}.author.name`, `${name}, autor`, embed.author.name, LIMITS.author);
    webUrl(`${path}.author.url`, `${name}, enlace del autor`, embed.author.url);
    image(`${path}.author.icon`, `${name}, icono del autor`, embed.author.icon);
    if (!embed.author.name.trim() && (embed.author.url || embed.author.icon)) {
      add(`${path}.author.name`, `${name}: el autor necesita un nombre.`);
    }
    limit(`${path}.footer.text`, `${name}, pie`, embed.footer.text, LIMITS.footer);
    image(`${path}.footer.icon`, `${name}, icono del pie`, embed.footer.icon);
    if (!embed.footer.text.trim() && embed.footer.icon) {
      add(`${path}.footer.text`, `${name}: el pie necesita un texto.`);
    }
    image(`${path}.thumbnail`, `${name}, miniatura`, embed.thumbnail);
    image(`${path}.image`, `${name}, imagen`, embed.image);
    if (embed.fields.length > LIMITS.fields) {
      add(path, `${name}: máximo ${String(LIMITS.fields)} campos.`);
    }
    embed.fields.forEach((field, position) => {
      const fieldPath = `${path}.fields.${field.id}`;
      const fieldName = `${name}, campo ${String(position + 1)}`;
      if (!field.name.trim() || !field.value.trim()) {
        add(fieldPath, `${fieldName}: necesita nombre y valor.`);
      }
      limit(`${fieldPath}.name`, `${fieldName}, nombre`, field.name, LIMITS.fieldName);
      limit(`${fieldPath}.value`, `${fieldName}, valor`, field.value, LIMITS.fieldValue);
    });
  };

  limit('content', 'Mensaje', draft.content, LIMITS.content);
  if (draft.embeds.length > LIMITS.embeds) {
    add('embeds', `Máximo ${String(LIMITS.embeds)} embeds por mensaje.`);
  }
  draft.embeds.forEach(checkEmbed);
  const total = draft.embeds.reduce((sum, embed) => sum + embedLength(embed), 0);
  if (total > LIMITS.embedsTotal) {
    add(
      'embeds',
      `Entre todos los embeds sobran ${String(total - LIMITS.embedsTotal)} caracteres (máximo ${String(LIMITS.embedsTotal)}).`,
    );
  }

  if (draft.buttonRows.length > LIMITS.buttonRows) {
    add('buttons', `Máximo ${String(LIMITS.buttonRows)} filas de botones.`);
  }
  draft.buttonRows.forEach((row, rowIndex) => {
    if (row.buttons.length === 0 || row.buttons.length > LIMITS.buttonsPerRow) {
      add(
        'buttons',
        `Fila ${String(rowIndex + 1)}: usa entre 1 y ${String(LIMITS.buttonsPerRow)} botones.`,
      );
    }
    row.buttons.forEach((button, index) => {
      const path = `buttons.${button.id}`;
      const name = `Botón ${String(index + 1)} de la fila ${String(rowIndex + 1)}`;
      if (!button.label.trim() && !button.emoji) add(path, `${name}: necesita texto o un emoji.`);
      limit(`${path}.label`, `${name}, texto`, button.label, LIMITS.buttonLabel);
      if (button.url) webUrl(`${path}.url`, `${name}, enlace`, button.url);
      else add(`${path}.url`, `${name}: falta el enlace.`);
      limit(`${path}.url`, `${name}, enlace`, button.url, LIMITS.buttonUrl);
    });
  });

  const files = draftFiles(draft);
  if (files.length > LIMITS.files) add('attachments', `Máximo ${String(LIMITS.files)} archivos.`);
  if (files.reduce((sum, { size }) => sum + size, 0) > LIMITS.requestBytes) {
    add('attachments', 'Entre todos los archivos se superan los 25 MiB.');
  }
  for (const attachment of draft.attachments) {
    const path = `attachments.${attachment.id}`;
    limit(path, `${attachment.asset.name}, texto alternativo`, attachment.altText, LIMITS.altText);
  }
  return problems;
}
