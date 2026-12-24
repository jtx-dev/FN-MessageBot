import { emptyDraft, newButton, newEmbed, newField } from '../../shared/message.ts';
import type { NewTemplate } from '../../shared/templates.ts';

const field = (name: string, value: string) => ({ ...newField(), name, value, inline: true });

/** Added once, on the first start, so the section is not empty. */
export function exampleTemplates(): NewTemplate[] {
  const folder = 'Ejemplos';
  return [
    {
      name: 'Anuncio',
      folder,
      draft: {
        ...emptyDraft(),
        embeds: [
          {
            ...newEmbed(),
            title: '📢 Título del anuncio',
            description:
              'Explica aquí la novedad en una o dos frases.\n\n**Qué cambia**\n- Primer punto\n- Segundo punto',
          },
        ],
      },
    },
    {
      name: 'Torneo',
      folder,
      draft: {
        ...emptyDraft(),
        content: '🏆 **¡Inscripciones abiertas!**',
        embeds: [
          {
            ...newEmbed(),
            color: 0x9b5de5,
            title: 'Nombre del torneo',
            description: 'Describe el formato y los requisitos.',
            fields: [
              field('Fecha', 'Inserta la fecha con 🕒'),
              field('Plazas', '32'),
              field('Premio', 'Por anunciar'),
            ],
          },
        ],
        buttonRows: [
          {
            id: crypto.randomUUID(),
            buttons: [
              { ...newButton(), label: 'Inscribirme', emoji: '📝', url: 'https://example.com' },
            ],
          },
        ],
      },
    },
    {
      name: 'Recordatorio',
      folder,
      draft: {
        ...emptyDraft(),
        content:
          '⏰ **Recordatorio:** el evento empieza pronto.\n> Inserta la hora con 🕒 y elige «Tiempo relativo».',
      },
    },
  ];
}
