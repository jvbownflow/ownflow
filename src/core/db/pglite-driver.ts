// server-only: this module must never be imported by a client component.
import { mkdirSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Database, Queryable, QueryResult, SqlParam } from "./types";

// PGlite is an embedded Postgres — real Postgres semantics, no Docker, no account.
// The exact same SQL migrations run here and on Supabase later.

let clientPromise: Promise<PGlite> | null = null;

function dataDir(): string | undefined {
  // Explicit ":memory:" -> ephemeral. Unset -> persistent local default.
  const dir = process.env.OWNFLOW_PGLITE_DIR ?? ".data/pglite";
  if (dir === ":memory:") return undefined;
  return isAbsolute(dir) ? dir : resolve(process.cwd(), dir);
}

function getClient(): Promise<PGlite> {
  if (!clientPromise) {
    const dir = dataDir();
    if (process.env.OWNFLOW_DB_DEBUG) console.log(`[pglite] opening ${dir ?? ":memory:"}`);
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
      const client = await getClient();
      return wrap(client).query(sql, params);
    },
    async exec(sql) {
      const client = await getClient();
      await client.exec(sql);
    },
    async transaction(fn) {
      const client = await getClient();
      return client.transaction(async (tx) => fn(wrap(tx))) as ReturnType<typeof fn>;
    },
  };
}

/** Flush pending writes and close the embedded database. */
export async function closePglite(): Promise<void> {
  if (clientPromise) {
    const c = await clientPromise;
    await c.close();
  }
  clientPromise = null;
}
