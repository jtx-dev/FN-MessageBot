import type { SendFailure } from '../../../shared/sending.ts';

export const SEND_FAILURES: Record<SendFailure, string> = {
  busy: 'Ya se está enviando un mensaje. Espera a que termine.',
  'not-connected': 'El bot no está conectado. Espera a que se conecte e inténtalo de nuevo.',
  'unknown-channel':
    'Ese canal ya no existe o el bot no puede verlo. Elige otro canal; el de pruebas se cambia en Ajustes.',
  permissions:
    'Al bot le faltan permisos en ese canal. Revisa los permisos del canal en Discord, o los que indica Ajustes.',
  'invalid-message':
    'Discord no acepta este mensaje. Comprueba que los enlaces y los emojis existan y que ningún texto tenga solo espacios.',
  'missing-file': 'Falta uno de los archivos guardados. Quítalo del mensaje y vuelve a añadirlo.',
  'too-large': 'Los archivos pesan demasiado para este servidor. Usa archivos más pequeños.',
  'invalid-token': 'Discord ya no acepta el token del bot. Cámbialo en Ajustes.',
  offline: 'No hay conexión a internet. El mensaje no se envió.',
  'discord-error':
    'Discord tuvo un problema. Mira si el mensaje llegó al canal antes de volver a enviarlo.',
  uncertain:
    'Se perdió la conexión durante el envío y no se sabe si el mensaje llegó. Mira el canal antes de volver a enviarlo.',
};
