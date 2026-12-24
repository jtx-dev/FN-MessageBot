/** Append only: a published migration must never change. Index + 1 is the schema version. */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE settings (
     key TEXT PRIMARY KEY NOT NULL,
     value TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE assets (
     hash TEXT PRIMARY KEY NOT NULL,
     size INTEGER NOT NULL,
     mime TEXT NOT NULL,
     created_at INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE drafts (
     id TEXT PRIMARY KEY NOT NULL,
     data TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;`,
  `CREATE TABLE sent_messages (
     message_id TEXT PRIMARY KEY NOT NULL,
     guild_id TEXT NOT NULL,
     channel_id TEXT NOT NULL,
     draft TEXT NOT NULL,
     notify TEXT NOT NULL,
     origin TEXT NOT NULL,
     sent_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX sent_messages_by_date ON sent_messages (sent_at DESC);`,
  `CREATE TABLE templates (
     id TEXT PRIMARY KEY NOT NULL,
     name TEXT NOT NULL,
     folder TEXT NOT NULL,
     draft TEXT NOT NULL,
     excerpt TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;`,
];
