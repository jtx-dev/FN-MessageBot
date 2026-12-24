import { useState } from 'react';
import { LIMITS } from '../../../shared/limits.ts';
import {
  newButton,
  newButtonRow,
  type LinkButton,
  type MessageDraft,
} from '../../../shared/message.ts';
import { SECONDARY } from '../connection/ui.ts';
import { InlineText } from '../preview/Markdown.tsx';
import { EmojiPicker } from './EmojiPicker.tsx';
import { ItemActions } from './ItemActions.tsx';
import { ProblemText } from './problems.tsx';
import { move, replace, useEditor, without } from './store.ts';
import { TextField } from './TextField.tsx';

type Row = MessageDraft['buttonRows'][number];

function ButtonFields({
  button,
  onChange,
}: {
  button: LinkButton;
  onChange: (next: LinkButton) => void;
}) {
  const [picking, setPicking] = useState(false);
  const path = `buttons.${button.id}`;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Texto del botón"
          path={`${path}.label`}
          value={button.label}
          max={LIMITS.buttonLabel}
          onChange={(label) => {
            onChange({ ...button, label });
          }}
        />
        <TextField
          label="Enlace del botón"
          type="url"
          path={`${path}.url`}
          value={button.url}
          max={LIMITS.buttonUrl}
          placeholder="https://"
          onChange={(url) => {
            onChange({ ...button, url: url.trim() });
          }}
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <button
          type="button"
          className={SECONDARY}
          aria-expanded={picking}
          onClick={() => {
            setPicking(!picking);
          }}
        >
          {button.emoji ? (
            <>
              Emoji: <InlineText source={button.emoji} />
            </>
          ) : (
            'Añadir emoji'
          )}
        </button>
        {button.emoji && (
          <button
            type="button"
            className={SECONDARY}
            onClick={() => {
              onChange({ ...button, emoji: '' });
            }}
          >
            Quitar emoji
          </button>
        )}
      </div>
      {picking && (
        <EmojiPicker
          onPick={(emoji) => {
            onChange({ ...button, emoji });
            setPicking(false);
          }}
        />
      )}
      <ProblemText path={path} />
    </>
  );
}

export function ButtonsEditor({ rows }: { rows: Row[] }) {
  const update = useEditor((state) => state.update);
  const remove = useEditor((state) => state.remove);
  const setRows = (buttonRows: Row[]) => {
    update((draft) => ({ ...draft, buttonRows }));
  };

  return (
    <section aria-labelledby="buttons" className="flex flex-col gap-3">
      <h2 id="buttons" className="font-semibold">
        Botones de enlace
      </h2>
      <ProblemText path="buttons" />
      {rows.map((row, rowIndex) => (
        <div
          key={row.id}
          className="flex flex-col gap-3 rounded-md border border-line bg-panel p-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm">Fila {rowIndex + 1}</span>
            <ItemActions
              name={`fila ${String(rowIndex + 1)}`}
              index={rowIndex}
              count={rows.length}
              onMove={(offset) => {
                setRows(move(rows, rowIndex, offset));
              }}
              onRemove={() => {
                remove('Fila de botones eliminada', (draft) => ({
                  ...draft,
                  buttonRows: without(draft.buttonRows, row.id),
                }));
              }}
            />
          </div>
          {row.buttons.map((button, index) => (
            <div key={button.id} className="flex flex-col gap-3 border-t border-line pt-3">
              <div className="flex items-center justify-between text-sm">
                <span>Botón {index + 1}</span>
                <ItemActions
                  name={`botón ${String(index + 1)} de la fila ${String(rowIndex + 1)}`}
                  index={index}
                  count={row.buttons.length}
                  onMove={(offset) => {
                    setRows(replace(rows, { ...row, buttons: move(row.buttons, index, offset) }));
                  }}
                  onRemove={() => {
                    const buttons = without(row.buttons, button.id);
                    remove('Botón eliminado', (draft) => ({
                      ...draft,
                      buttonRows: buttons.length
                        ? replace(draft.buttonRows, { ...row, buttons })
                        : without(draft.buttonRows, row.id),
                    }));
                  }}
                />
              </div>
              <ButtonFields
                button={button}
                onChange={(next) => {
                  setRows(replace(rows, { ...row, buttons: replace(row.buttons, next) }));
                }}
              />
            </div>
          ))}
          <button
            type="button"
            className={`${SECONDARY} self-start text-sm`}
            disabled={row.buttons.length >= LIMITS.buttonsPerRow}
            onClick={() => {
              setRows(replace(rows, { ...row, buttons: [...row.buttons, newButton()] }));
            }}
          >
            Añadir botón a la fila
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${SECONDARY} self-start`}
        disabled={rows.length >= LIMITS.buttonRows}
        onClick={() => {
          setRows([...rows, newButtonRow()]);
        }}
      >
        Añadir fila de botones
      </button>
    </section>
  );
}
