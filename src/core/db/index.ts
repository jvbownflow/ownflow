import "server-only";
import type { Database } from "./types";
import { createPgliteDatabase, closePglite } from "./pglite-driver";
import { createPgDatabase, closePg } from "./pg-driver";

let db: Database | null = null;

/**
 * Driver selection via OWNFLOW_DB_DRIVER:
 *   "pg"      (default) — wire protocol; dev PGlite socket server or Supabase (Phase F)
 *   "pglite"           — in-process embedded; tests and scripts/db-server.ts
 */
export function getDatabase(): Database {
  if (db) return db;
  const driver = process.env.OWNFLOW_DB_DRIVER ?? "pg";
  switch (driver) {
    case "pg":
      db = createPgDatabase();
      return db;
    case "pglite":
      db = createPgliteDatabase();
      return db;
    default:
      throw new Error(`Unknown OWNFLOW_DB_DRIVER: ${driver}`);
  }
}

/** Flush + close the active connection. Call at the end of CLI scripts. */
export async function closeDatabase(): Promise<void> {
  await Promise.all([closePglite(), closePg()]);
  db = null;
}

export type { Database, Queryable } from "./types";
