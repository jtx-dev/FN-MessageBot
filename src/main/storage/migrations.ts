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
];
