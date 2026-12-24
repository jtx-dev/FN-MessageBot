import type { ChannelPermission, ConnectionState, ConnectResult } from '../../../shared/discord.ts';

export const STATUS_LABELS: Record<ConnectionState['status'], string> = {
  'no-token': 'Sin configurar',
  connecting: 'Conectando…',
  connected: 'Conectado',
  reconnecting: 'Reconectando…',
  'invalid-token': 'Token no válido',
  offline: 'Sin conexión',
  'discord-error': 'Discord no responde',
};

type Failure = Extract<ConnectResult, { ok: false }>['reason'];

export const FAILURE_MESSAGES: Record<Failure, string> = {
  'invalid-token':
    'Discord no acepta este token. Cópialo completo desde la sección Bot del portal o genera uno nuevo con Reset Token.',
  offline: 'No hay conexión con Discord. Revisa tu conexión a internet y vuelve a intentarlo.',
  'discord-error': 'Discord no responde correctamente. Espera unos minutos y vuelve a intentarlo.',
  busy: 'Ya hay un intento de conexión en curso. Espera a que termine.',
};

export const PERMISSION_LABELS: Record<ChannelPermission, string> = {
  view: 'Ver canal',
  send: 'Enviar mensajes',
  embed: 'Insertar enlaces',
  attach: 'Adjuntar archivos',
  history: 'Leer el historial',
};
