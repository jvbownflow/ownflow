import "server-only";
import { mkdirSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Database, Queryable, QueryResult, SqlParam } from "./types";

// In-process PGlite driver. Used by:
//   * the test suite (OWNFLOW_PGLITE_DIR=":memory:")
//   * scripts/db-server.ts, which injects its single instance via __setSharedInstance
//     so migrate/seed operate on the exact instance it then serves over a socket.
//
// The running app never uses this driver directly (multiple Next workers would
// open competing instances) — it talks to the socket server through pg-driver.

let clientPromise: Promise<PGlite> | null = null;
let sharedInstance: PGlite | null = null;

/** Called by scripts/db-server.ts. */
export function __setSharedInstance(db: PGlite): void {
  sharedInstance = db;
}

function dataDir(): string | undefined {
  const dir = process.env.OWNFLOW_PGLITE_DIR ?? ".data/pglite";
  if (dir === ":memory:") return undefined;
  return isAbsolute(dir) ? dir : resolve(process.cwd(), dir);
}

function getClient(): Promise<PGlite> {
  if (sharedInstance) return Promise.resolve(sharedInstance);
  if (!clientPromise) {
    const dir = dataDir();
    if (dir) mkdirSync(dir, { recursive: true });
    clientPromise = PGlite.create(dir ? { dataDir: dir } : {});
  }
  return clientPromise;
}

function wrap(conn: Pick<PGlite, "query" | "exec">): Queryable {
  return {
    async query<Row = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
      const res = await conn.query<Row>(sql, params as unknown[]);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length } satisfies QueryResult<Row>;
    },
    async exec(sql: string) {
      await conn.exec(sql);
    },
  };
}

export function createPgliteDatabase(): Database {
  return {
    async query(sql, params) {
      return wrap(await getClient()).query(sql, params);
    },
    async exec(sql) {
      await (await getClient()).exec(sql);
    },
    async transaction(fn) {
      const client = await getClient();
      return client.transaction(async (tx) => fn(wrap(tx))) as ReturnType<typeof fn>;
    },
  };
}

/** Flush pending writes and close the embedded database (CLI scripts / tests). */
export async function closePglite(): Promise<void> {
  if (sharedInstance) return; // owned by db-server
  if (clientPromise) {
    const c = await clientPromise;
    await c.close();
  }
  clientPromise = null;
}
