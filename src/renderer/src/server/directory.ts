import { createContext, use, useCallback, useMemo, useRef, useState } from 'react';
import type { GuildCatalog, MemberSummary } from '../../../shared/discord.ts';
import type { Inline } from '../../../shared/markdown.ts';
import { formatTimestamp } from '../../../shared/timestamps.ts';

/** What is known about the server, used to turn IDs into readable names. */
export interface Directory {
  catalog: GuildCatalog;
  members: ReadonlyMap<string, string>;
  /** Null means that Discord refused the search. */
  searchMembers: (query: string) => Promise<MemberSummary[] | null>;
  /** Looks up a name that is not known yet. */
  requestMember: (id: string) => void;
}

const EMPTY: GuildCatalog = { channels: [], roles: [], emojis: [] };

export const DirectoryContext = createContext<Directory>({
  catalog: EMPTY,
  members: new Map(),
  searchMembers: () => Promise.resolve(null),
  requestMember: () => undefined,
});
export const useDirectory = () => use(DirectoryContext);

export function useServerDirectory(guildId: string, catalog: GuildCatalog | null): Directory {
  const [members, setMembers] = useState<ReadonlyMap<string, string>>(new Map());
  const requested = useRef(new Set<string>());

  const remember = useCallback((found: MemberSummary[]) => {
    setMembers(
      (current) => new Map([...current, ...found.map(({ id, name }) => [id, name] as const)]),
    );
  }, []);

  const searchMembers = useCallback(
    async (query: string) => {
      const found = await window.api.searchMembers({ guildId, query });
      if (found?.length) remember(found);
      return found;
    },
    [guildId, remember],
  );

  // The names can only be read while connected, which is when there is a catalog.
  const online = catalog !== null;
  const requestMember = useCallback(
    (id: string) => {
      if (!online || requested.current.has(id)) return;
      requested.current.add(id);
      void window.api.getMember({ guildId, userId: id }).then((member) => {
        if (member) remember([member]);
      });
    },
    [guildId, online, remember],
  );

  return useMemo(
    () => ({ catalog: catalog ?? EMPTY, members, searchMembers, requestMember }),
    [catalog, members, searchMembers, requestMember],
  );
}

/** The text that stands for a mention, emoji or date, or null for ordinary text. */
export function readableLabel(node: Inline, { catalog, members }: Directory): string | null {
  if (node.type === 'timestamp') return formatTimestamp(node.unix, node.style);
  if (node.type === 'emoji') return `:${node.name}:`;
  if (node.type === 'broadcast') return `@${node.name}`;
  if (node.type !== 'mention') return null;
  if (node.kind === 'user') return `@${members.get(node.id) ?? 'usuario desconocido'}`;
  if (node.kind === 'role') {
    return `@${catalog.roles.find(({ id }) => id === node.id)?.name ?? 'rol desconocido'}`;
  }
  return `#${catalog.channels.find(({ id }) => id === node.id)?.name ?? 'canal desconocido'}`;
}
