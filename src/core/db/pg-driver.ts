import "server-only";
import pg from "pg";
import type { Database, QueryResult, SqlParam } from "./types";

// Wire-protocol Postgres driver. In dev it points at the local PGlite socket
// server (scripts/db-server.ts); in Phase F, OWNFLOW_DATABASE_URL becomes the
// Supabase connection string and nothing else changes.

const { Pool } = pg;

// node-postgres returns numeric/decimal as strings by default — same as PGlite,
// so money columns behave identically across dev and Phase F.

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (!pool) {
    const connectionString =
      process.env.OWNFLOW_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/postgres";
    pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000 });
    pool.on("error", (err) => console.error("[db] pool error", err));
  }
  return pool;
}

function normalize<Row>(res: pg.QueryResult): QueryResult<Row> {
  return { rows: res.rows as Row[], rowCount: res.rowCount ?? res.rows.length };
}

const TRANSIENT = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE"]);

/** Retry once on a transient connection error — smooths over the dev db server
 *  still booting when Next serves its first request. */
async function withRetry<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code && TRANSIENT.has(code)) {
      await new Promise((r) => setTimeout(r, 1500));
      return op();
    }
    throw err;
  }
}

export function createPgDatabase(): Database {
  return {
    async query<Row = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
      return withRetry(async () => normalize<Row>(await getPool().query(sql, params as unknown[])));
    },
    async exec(sql: string) {
      // Simple-query protocol: allows multiple statements in one string.
      await withRetry(() => getPool().query(sql));
    },
    async transaction(fn) {
      const client = await withRetry(() => getPool().connect());
      try {
        await client.query("begin");
        const result = await fn({
          async query<Row = Record<string, unknown>>(sql: string, params: SqlParam[] = []) {
            return normalize<Row>(await client.query(sql, params as unknown[]));
          },
          async exec(sql: string) {
            await client.query(sql);
          },
        });
        await client.query("commit");
        return result;
      } catch (err) {
        await client.query("rollback").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

export async function closePg(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
