import type { GuildCatalog } from '../../../shared/discord.ts';
import { PERMISSION_LABELS } from '../connection/messages.ts';

export function ServerDetails({ catalog }: { catalog: GuildCatalog }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <details>
        <summary className="cursor-pointer">Canales ({catalog.channels.length})</summary>
        <ul className="mt-2 flex flex-col gap-1 pl-4">
          {catalog.channels.map(({ id, name, missingPermissions }) => (
            <li key={id}>
              {name}
              {missingPermissions.length > 0 && (
                <span className="text-muted">
                  {' '}
                  · Falta: {missingPermissions.map((key) => PERMISSION_LABELS[key]).join(', ')}
                </span>
              )}
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary className="cursor-pointer">Roles ({catalog.roles.length})</summary>
        <ul className="mt-2 flex flex-col gap-1 pl-4">
          {catalog.roles.map(({ id, name, mentionable }) => (
            <li key={id}>
              {name}
              {!mentionable && <span className="text-muted"> · No mencionable</span>}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
