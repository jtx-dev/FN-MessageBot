import type { ConnectionState } from '../../../shared/discord.ts';
import { STATUS_LABELS } from './messages.ts';
import { SECONDARY } from './ui.ts';

const COLORS: Record<ConnectionState['status'], string> = {
  'no-token': 'bg-muted',
  connecting: 'bg-accent',
  connected: 'bg-success',
  reconnecting: 'bg-accent',
  'invalid-token': 'bg-danger',
  offline: 'bg-danger',
  'discord-error': 'bg-danger',
};

export function ConnectionStatus({ state }: { state: ConnectionState }) {
  const canRetry = state.status === 'offline' || state.status === 'discord-error';
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p role="status" className="flex items-center gap-2">
        <span aria-hidden="true" className={`size-2 rounded-full ${COLORS[state.status]}`} />
        {STATUS_LABELS[state.status]}
      </p>
      {state.status === 'connected' && <p className="truncate text-muted">{state.botName}</p>}
      {canRetry && (
        <button
          type="button"
          className={SECONDARY}
          onClick={() => void window.api.retryConnection()}
        >
          Reintentar ahora
        </button>
      )}
    </div>
  );
}
