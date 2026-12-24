import { useEffect, useState } from 'react';
import type { TemplateSummary, TransferResult } from '../../../shared/templates.ts';
import { FIELD, PRIMARY, SECONDARY } from '../connection/ui.ts';
import { normalize } from '../editor/emoji.ts';
import { useEditor } from '../editor/store.ts';
import { listFolders, TemplateForm } from '../templates/TemplateForm.tsx';

const TRANSFER_FAILURES: Record<Extract<TransferResult, { status: 'failed' }>['reason'], string> = {
  'invalid-file': 'Ese archivo no contiene plantillas válidas o está dañado. No se importó nada.',
  'too-large': 'Las plantillas ocupan demasiado. Expórtalas en grupos más pequeños.',
  'missing-file': 'Falta una de las imágenes de las plantillas, así que no se pudo completar.',
  disk: 'No se pudo leer o escribir el archivo. Comprueba la carpeta y el espacio libre.',
};

const plural = (count: number) => (count === 1 ? '1 plantilla' : `${String(count)} plantillas`);

const ACTION = `${SECONDARY} px-3! py-1! text-sm`;

export function TemplatesView({ onOpen }: { onOpen: () => void }) {
  const [templates, setTemplates] = useState<TemplateSummary[]>();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<{ id: string; action: 'rename' | 'delete' }>();
  const [notice, setNotice] = useState<{ text: string; failed: boolean }>();
  const { openTemplate, template: linked, setTemplate } = useEditor();

  const refresh = async () => {
    setTemplates(await window.api.listTemplates());
  };
  const run = async (action: () => Promise<unknown>, failure: string) => {
    try {
      await action();
      setNotice(undefined);
      setActive(undefined);
      await refresh();
    } catch {
      setNotice({ text: failure, failed: true });
    }
  };

  useEffect(() => {
    let current = true;
    window.api.listTemplates().then(
      (list) => {
        if (current) setTemplates(list);
      },
      () => {
        if (!current) return;
        setTemplates([]);
        setNotice({ text: 'No se pudieron leer las plantillas.', failed: true });
      },
    );
    return () => {
      current = false;
    };
  }, []);

  if (!templates) return <p className="text-muted">Cargando…</p>;

  const wanted = normalize(query.trim());
  const visible = templates.filter(({ name, folder, excerpt }) =>
    normalize(`${name} ${folder} ${excerpt}`).includes(wanted),
  );
  const folders = listFolders(templates);

  async function open({ id, name }: TemplateSummary) {
    const found = await window.api.getTemplate(id);
    if (!found) throw new Error('Missing');
    await openTemplate({ id, name }, found.draft);
    onOpen();
  }

  async function transfer(kind: 'export' | 'import', action: Promise<TransferResult>) {
    const result = await action.catch((): TransferResult => ({ status: 'failed', reason: 'disk' }));
    if (result.status === 'cancelled') return;
    if (result.status === 'failed') {
      setNotice({ text: TRANSFER_FAILURES[result.reason], failed: true });
      return;
    }
    const verb = kind === 'export' ? 'Exportación terminada' : 'Importación terminada';
    setNotice({ text: `${verb}: ${plural(result.count)}.`, failed: false });
    await refresh();
  }

  const row = (template: TemplateSummary) => {
    const { id, name, folder, excerpt } = template;
    const action = active?.id === id ? active.action : undefined;
    return (
      <li
        key={id}
        aria-label={name}
        className="flex flex-col gap-3 rounded-md border border-line bg-panel p-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <p className="line-clamp-2 text-sm text-muted">{excerpt || 'Sin texto'}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className={`${PRIMARY} px-3! py-1! text-sm`}
              onClick={() => void run(() => open(template), 'No se pudo abrir la plantilla.')}
            >
              Usar
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => {
                setActive({ id, action: 'rename' });
              }}
            >
              Renombrar
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() =>
                void run(() => window.api.duplicateTemplate(id), 'No se pudo duplicar.')
              }
            >
              Duplicar
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => void transfer('export', window.api.exportTemplates([id]))}
            >
              Exportar
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => {
                setActive({ id, action: 'delete' });
              }}
            >
              Eliminar
            </button>
          </div>
        </div>
        {action === 'rename' && (
          <TemplateForm
            initial={{ name, folder }}
            folders={folders}
            onCancel={() => {
              setActive(undefined);
            }}
            onSave={async (details) => {
              await window.api.renameTemplate({ id, ...details });
              if (linked?.id === id) setTemplate({ id, name: details.name });
              setActive(undefined);
              await refresh();
            }}
          />
        )}
        {action === 'delete' && (
          <div className="flex items-center gap-3 text-sm">
            <p>¿Eliminar «{name}»? No se puede deshacer.</p>
            <button
              type="button"
              className={`${ACTION} text-danger`}
              onClick={() =>
                void run(async () => {
                  await window.api.deleteTemplate(id);
                  if (linked?.id === id) setTemplate(undefined);
                }, 'No se pudo eliminar.')
              }
            >
              Sí, eliminar
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => {
                setActive(undefined);
              }}
            >
              Cancelar
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex gap-3">
        <input
          type="search"
          aria-label="Buscar plantillas"
          placeholder="Buscar por nombre, carpeta o texto"
          className={FIELD}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <button
          type="button"
          className={SECONDARY}
          onClick={() => void transfer('import', window.api.importTemplates())}
        >
          Importar
        </button>
        <button
          type="button"
          className={`${SECONDARY} whitespace-nowrap`}
          disabled={visible.length === 0}
          onClick={() =>
            void transfer('export', window.api.exportTemplates(visible.map(({ id }) => id)))
          }
        >
          {wanted ? 'Exportar resultados' : 'Exportar todas'}
        </button>
      </div>
      {notice && (
        <p role={notice.failed ? 'alert' : 'status'} className={notice.failed ? 'text-danger' : ''}>
          {notice.text}
        </p>
      )}
      {templates.length === 0 && (
        <p className="text-muted">
          Todavía no hay plantillas. Compón un mensaje en el Editor y pulsa «Guardar como
          plantilla…».
        </p>
      )}
      {templates.length > 0 && visible.length === 0 && (
        <p className="text-muted">Ninguna plantilla coincide con la búsqueda.</p>
      )}
      {[...folders, ''].map((folder) => {
        const items = visible.filter((template) => template.folder === folder);
        if (items.length === 0) return null;
        return (
          <section key={folder} aria-label={folder || 'Sin carpeta'}>
            <h2 className="mb-3 font-semibold">{folder || 'Sin carpeta'}</h2>
            <ul className="flex flex-col gap-3">{items.map(row)}</ul>
          </section>
        );
      })}
    </div>
  );
}
