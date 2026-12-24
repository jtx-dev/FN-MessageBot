import { useEffect, useState } from 'react';
import type {
  ConnectionState,
  Destination,
  GuildCatalog,
  GuildSummary,
} from '../../../shared/discord.ts';

export interface Connection {
  /** Undefined until the first answer from the main process. */
  state: ConnectionState | undefined;
  guilds: GuildSummary[];
  /** Undefined while loading, null when nothing has been chosen. */
  destination: Destination | null | undefined;
  saveDestination: (destination: Destination) => Promise<void>;
  /** Increases whenever the server data changes. */
  revision: number;
}

export function useConnection(): Connection {
  const [state, setState] = useState<ConnectionState>();
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [destination, setDestination] = useState<Destination | null>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    // A pushed state is always newer than the initial answer.
    const offConnection = window.api.onConnectionChange(setState);
    const offCatalog = window.api.onCatalogChange(() => {
      setRevision((current) => current + 1);
    });
    void window.api.getConnection().then((initial) => {
      setState((current) => current ?? initial);
    });
    void window.api.getDestination().then(setDestination);
    return () => {
      offConnection();
      offCatalog();
    };
  }, []);

  const status = state?.status;
  useEffect(() => {
    let current = true;
    void window.api.listGuilds().then((next) => {
      if (current) setGuilds(next);
    });
    return () => {
      current = false;
    };
  }, [status, revision]);

  return {
    state,
    guilds,
    destination,
    revision,
    saveDestination: async (next) => {
      await window.api.setDestination(next);
      setDestination(next);
    },
  };
}

export function useCatalog(guildId: string, revision: number): GuildCatalog | null {
  const [loaded, setLoaded] = useState<{ guildId: string; catalog: GuildCatalog | null }>();
  useEffect(() => {
    if (!guildId) return;
    let current = true;
    void window.api.getCatalog(guildId).then((catalog) => {
      if (current) setLoaded({ guildId, catalog });
    });
    return () => {
      current = false;
    };
  }, [guildId, revision]);
  return loaded?.guildId === guildId ? loaded.catalog : null;
}
