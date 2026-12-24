import { LIMITS } from '../../../shared/limits.ts';
import { duplicateEmbed, newField, type Embed } from '../../../shared/message.ts';
import { FIELD, SECONDARY } from '../connection/ui.ts';
import { ColorField, toHex } from './ColorField.tsx';
import { fromLocalInput, toLocalInput } from './dates.ts';
import { ImageField } from './ImageField.tsx';
import { ItemActions } from './ItemActions.tsx';
import { MarkdownEditor } from './MarkdownEditor.tsx';
import { ProblemText } from './problems.tsx';
import { move, replace, useEditor, without } from './store.ts';
import { TextField } from './TextField.tsx';

interface Props {
  embed: Embed;
  index: number;
  count: number;
}

export function EmbedEditor({ embed, index, count }: Props) {
  const update = useEditor((state) => state.update);
  const remove = useEditor((state) => state.remove);
  const path = `embeds.${embed.id}`;
  const name = `embed ${String(index + 1)}`;

  // Works on the latest version: an image may finish loading after other edits.
  const change = (edit: (current: Embed) => Partial<Embed>) => {
    update((draft) => ({
      ...draft,
      embeds: draft.embeds.map((item) =>
        item.id === embed.id ? { ...item, ...edit(item) } : item,
      ),
    }));
  };
  const set = (changes: Partial<Embed>) => {
    change(() => changes);
  };

  return (
    <details
      open
      className="rounded-md border border-l-4 border-line bg-panel"
      style={{ borderLeftColor: embed.color === null ? undefined : toHex(embed.color) }}
    >
      <summary className="flex cursor-pointer items-center justify-between gap-2 p-3">
        <span className="min-w-0 truncate font-semibold">
          Embed {index + 1}
          {embed.title && <span className="font-normal text-muted"> · {embed.title}</span>}
        </span>
        <ItemActions
          name={name}
          index={index}
          count={count}
          onMove={(offset) => {
            update((draft) => ({ ...draft, embeds: move(draft.embeds, index, offset) }));
          }}
          onDuplicate={
            count < LIMITS.embeds
              ? () => {
                  update((draft) => ({
                    ...draft,
                    embeds: draft.embeds.toSpliced(index + 1, 0, duplicateEmbed(embed)),
                  }));
                }
              : undefined
          }
          onRemove={() => {
            remove('Embed eliminado', (draft) => ({
              ...draft,
              embeds: without(draft.embeds, embed.id),
            }));
          }}
        />
      </summary>
      <div className="flex flex-col gap-5 p-4 pt-1">
        <ProblemText path={path} />
        <ColorField
          value={embed.color}
          onChange={(color) => {
            set({ color });
          }}
        />
        <TextField
          label="Título"
          path={`${path}.title`}
          value={embed.title}
          max={LIMITS.title}
          onChange={(title) => {
            set({ title });
          }}
        />
        <TextField
          label="Enlace del título"
          type="url"
          path={`${path}.url`}
          value={embed.url}
          placeholder="https://"
          onChange={(url) => {
            set({ url: url.trim() });
          }}
        />
        <MarkdownEditor
          label="Descripción"
          path={`${path}.description`}
          value={embed.description}
          max={LIMITS.description}
          onChange={(description) => {
            set({ description });
          }}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm">
            Campos ({embed.fields.length}/{LIMITS.fields})
          </legend>
          {embed.fields.map((field, position) => {
            const fieldPath = `${path}.fields.${field.id}`;
            const setField = (changes: Partial<typeof field>) => {
              set({ fields: replace(embed.fields, { ...field, ...changes }) });
            };
            return (
              <div key={field.id} className="flex flex-col gap-3 rounded-md border border-line p-3">
                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={field.inline}
                      onChange={(event) => {
                        setField({ inline: event.target.checked });
                      }}
                    />
                    En línea con otros
                  </label>
                  <ItemActions
                    name={`campo ${String(position + 1)}`}
                    index={position}
                    count={embed.fields.length}
                    onMove={(offset) => {
                      set({ fields: move(embed.fields, position, offset) });
                    }}
                    onRemove={() => {
                      remove('Campo eliminado', (draft) => ({
                        ...draft,
                        embeds: replace(draft.embeds, {
                          ...embed,
                          fields: without(embed.fields, field.id),
                        }),
                      }));
                    }}
                  />
                </div>
                <TextField
                  label="Nombre"
                  path={`${fieldPath}.name`}
                  value={field.name}
                  max={LIMITS.fieldName}
                  onChange={(next) => {
                    setField({ name: next });
                  }}
                />
                <MarkdownEditor
                  label="Valor"
                  path={`${fieldPath}.value`}
                  value={field.value}
                  max={LIMITS.fieldValue}
                  onChange={(value) => {
                    setField({ value });
                  }}
                />
                <ProblemText path={fieldPath} />
              </div>
            );
          })}
          <button
            type="button"
            className={`${SECONDARY} self-start text-sm`}
            disabled={embed.fields.length >= LIMITS.fields}
            onClick={() => {
              set({ fields: [...embed.fields, newField()] });
            }}
          >
            Añadir campo
          </button>
        </fieldset>
        <ImageField
          label="Imagen"
          path={`${path}.image`}
          value={embed.image}
          onChange={(image) => {
            set({ image });
          }}
        />
        <ImageField
          label="Miniatura"
          path={`${path}.thumbnail`}
          value={embed.thumbnail}
          onChange={(thumbnail) => {
            set({ thumbnail });
          }}
        />
        <details>
          <summary className="cursor-pointer text-sm">Autor</summary>
          <div className="flex flex-col gap-3 pt-3">
            <TextField
              label="Nombre del autor"
              path={`${path}.author.name`}
              value={embed.author.name}
              max={LIMITS.author}
              onChange={(next) => {
                set({ author: { ...embed.author, name: next } });
              }}
            />
            <TextField
              label="Enlace del autor"
              type="url"
              path={`${path}.author.url`}
              value={embed.author.url}
              placeholder="https://"
              onChange={(url) => {
                set({ author: { ...embed.author, url: url.trim() } });
              }}
            />
            <ImageField
              label="Icono del autor"
              path={`${path}.author.icon`}
              value={embed.author.icon}
              onChange={(icon) => {
                change(({ author }) => ({ author: { ...author, icon } }));
              }}
            />
          </div>
        </details>
        <details>
          <summary className="cursor-pointer text-sm">Pie y fecha</summary>
          <div className="flex flex-col gap-3 pt-3">
            <TextField
              label="Texto del pie"
              path={`${path}.footer.text`}
              value={embed.footer.text}
              max={LIMITS.footer}
              onChange={(text) => {
                set({ footer: { ...embed.footer, text } });
              }}
            />
            <ImageField
              label="Icono del pie"
              path={`${path}.footer.icon`}
              value={embed.footer.icon}
              onChange={(icon) => {
                change(({ footer }) => ({ footer: { ...footer, icon } }));
              }}
            />
            <label className="flex flex-col gap-1 text-sm">
              Fecha del pie (opcional)
              <input
                type="datetime-local"
                className={FIELD}
                value={embed.timestamp ? toLocalInput(new Date(embed.timestamp)) : ''}
                onChange={(event) => {
                  const date = fromLocalInput(event.target.value);
                  set({ timestamp: date?.toISOString() ?? null });
                }}
              />
            </label>
          </div>
        </details>
      </div>
    </details>
  );
}
