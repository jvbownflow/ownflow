// server-only: this module must never be imported by a client component.
import type { Database } from "./types";
import { createPgliteDatabase, closePglite } from "./pglite-driver";

let db: Database | null = null;

export function getDatabase(): Database {
  if (db) return db;
  const driver = process.env.OWNFLOW_DB_DRIVER ?? "pglite";
  switch (driver) {
    case "pglite":
      db = createPgliteDatabase();
      return db;
    case "supabase":
      // Wired in Phase F once the Supabase project exists.
      throw new Error("OWNFLOW_DB_DRIVER=supabase is not connected yet (Phase F).");
    default:
      throw new Error(`Unknown OWNFLOW_DB_DRIVER: ${driver}`);
  }
}

/** Flush + close the underlying connection. Call at the end of CLI scripts. */
export async function closeDatabase(): Promise<void> {
  await closePglite();
  db = null;
}

export type { Database, Queryable } from "./types";
