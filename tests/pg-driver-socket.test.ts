/**
 * Integration test for the real dev topology: a wire-protocol `pg` client
 * talking to PGlite over the socket server (scripts/db-server.ts), instead of
 * the in-process `pglite` driver the rest of the suite uses. Exercises the
 * exact query/transaction path Next.js uses against the local dev DB.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { getDatabase, closeDatabase } from "@/core/db";
import { runMigrations } from "../scripts/migrate";

let pglite: PGlite;
let server: PGLiteSocketServer;

beforeAll(async () => {
  pglite = await PGlite.create({});
  server = new PGLiteSocketServer({ db: pglite, port: 0, host: "127.0.0.1", maxConnections: 10, idleTimeout: 0 });
  await server.start();

  process.env.OWNFLOW_DB_DRIVER = "pg";
  process.env.OWNFLOW_DATABASE_URL = `postgres://postgres:postgres@${server.getServerConn()}/postgres`;
});

afterAll(async () => {
  await closeDatabase();
  await server.stop();
  await pglite.close();
});

describe("pg driver over the PGlite socket server", () => {
  it("applies migrations, queries and runs a transaction over the wire protocol", async () => {
    const applied = await runMigrations();
    expect(applied.length).toBeGreaterThan(0);

    const db = getDatabase();
    const tables = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public'",
    );
    const names = tables.rows.map((r) => r.tablename);
    expect(names).toEqual(expect.arrayContaining(["organizations", "customers", "quotes", "domain_events"]));

    const org = (
      await db.query<{ id: string }>(
        "insert into organizations (name, slug) values ($1,$2) returning id",
        ["Wire Protocol Org", "wire-protocol-org"],
      )
    ).rows[0]!;
    expect(org.id).toBeTruthy();

    // A failing transaction must roll back over the socket connection too.
    await expect(
      db.transaction(async (tx) => {
        await tx.query("insert into organizations (name, slug) values ($1,$2)", ["Rollback Org", "rollback-org"]);
        throw new Error("force rollback");
      }),
    ).rejects.toThrow("force rollback");

    const rolledBack = await db.query("select 1 from organizations where slug = $1", ["rollback-org"]);
    expect(rolledBack.rows.length).toBe(0);

    // Re-running migrations against the same instance is a no-op (idempotent).
    const reapplied = await runMigrations();
    expect(reapplied.length).toBe(0);
  });
});
