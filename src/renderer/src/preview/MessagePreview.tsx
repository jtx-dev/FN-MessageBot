import type { ReactNode } from 'react';
import {
  isDraftEmpty,
  type Attachment,
  type Embed,
  type Image,
  type MessageDraft,
} from '../../../shared/message.ts';
import { formatTimestamp } from '../../../shared/timestamps.ts';
import { hasProtocol } from '../../../shared/validation.ts';
import { toHex } from '../editor/ColorField.tsx';
import { assetUrl, formatSize } from '../editor/files.tsx';
import { InlineText, Markdown, Spoiler } from './Markdown.tsx';
import './preview.css';

function imageSource(image: Image | null): string | null {
  if (image?.kind === 'file') return assetUrl(image.asset);
  return image && hasProtocol(image.url, 'https:') ? image.url : null;
}

function MaybeLink({ url, children }: { url: string; children: ReactNode }) {
  if (!hasProtocol(url, 'http:', 'https:')) return children;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function EmbedPreview({ embed }: { embed: Embed }) {
  const authorIcon = imageSource(embed.author.icon);
  const thumbnail = imageSource(embed.thumbnail);
  const image = imageSource(embed.image);
  const footerIcon = imageSource(embed.footer.icon);
  const date = embed.timestamp && formatTimestamp(Date.parse(embed.timestamp) / 1000, 's');

  return (
    <article
      className="dc-embed"
      style={{ borderLeftColor: embed.color === null ? undefined : toHex(embed.color) }}
    >
      <div className="dc-embed-body">
        {embed.author.name && (
          <div className="dc-author">
            {authorIcon && <img src={authorIcon} alt="" />}
            <MaybeLink url={embed.author.url}>{embed.author.name}</MaybeLink>
          </div>
        )}
        {embed.title && (
          <div className="dc-title">
            <MaybeLink url={embed.url}>
              <InlineText source={embed.title} />
            </MaybeLink>
          </div>
        )}
        {embed.description && <Markdown source={embed.description} />}
        {embed.fields.length > 0 && (
          <div className="dc-fields">
            {embed.fields.map((field) => (
              <div key={field.id} className={field.inline ? 'dc-field dc-inline' : 'dc-field'}>
                <div className="dc-field-name">
                  <InlineText source={field.name} />
                </div>
                <Markdown source={field.value} />
              </div>
            ))}
          </div>
        )}
      </div>
      {thumbnail && <img className="dc-thumbnail" src={thumbnail} alt="Miniatura del embed" />}
      {image && <img className="dc-image" src={image} alt="Imagen del embed" />}
      {(embed.footer.text || date) && (
        <footer className="dc-footer">
          {footerIcon && embed.footer.text && <img src={footerIcon} alt="" />}
          {[embed.footer.text, date].filter(Boolean).join(' • ')}
        </footer>
      )}
    </article>
  );
}

function AttachmentPreview({ attachment }: { attachment: Attachment }) {
  const { asset, altText, spoiler } = attachment;
  const content = asset.mime.startsWith('image/') ? (
    <img src={assetUrl(asset)} alt={altText || asset.name} />
  ) : (
    <span className="dc-file">
      {asset.name}
      <small>{formatSize(asset.size)}</small>
    </span>
  );
  return spoiler ? <Spoiler className="dc-hidden-file">{content}</Spoiler> : content;
}

interface Props {
  draft: MessageDraft;
  botName: string;
  theme: 'dark' | 'light';
}

export function MessagePreview({ draft, botName, theme }: Props) {
  if (isDraftEmpty(draft)) {
    return (
      <div className={`dc dc-${theme}`}>
        <p className="dc-empty">Escribe un mensaje o añade un embed para verlo aquí.</p>
      </div>
    );
  }
  return (
    <div className={`dc dc-${theme}`} data-testid="preview">
      <div className="dc-avatar" aria-hidden="true">
        {botName.charAt(0).toUpperCase()}
      </div>
      <div className="dc-message">
        <div className="dc-header">
          <strong>{botName}</strong>
          <span className="dc-app">APP</span>
          <time>{new Date().toLocaleTimeString('es', { timeStyle: 'short' })}</time>
        </div>
        {draft.content && <Markdown source={draft.content} />}
        {draft.attachments.length > 0 && (
          <div className="dc-attachments">
            {draft.attachments.map((attachment) => (
              <AttachmentPreview key={attachment.id} attachment={attachment} />
            ))}
          </div>
        )}
        {draft.embeds.map((embed) => (
          <EmbedPreview key={embed.id} embed={embed} />
        ))}
        {draft.buttonRows.map((row) => (
          <div key={row.id} className="dc-buttons">
            {row.buttons.map((button) => (
              <span key={button.id} className="dc-button">
                {button.emoji && <InlineText source={button.emoji} />}
                {button.label}
                <span aria-hidden="true">↗</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
