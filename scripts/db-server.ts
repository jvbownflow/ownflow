/**
 * Local dev database: a SINGLE PGlite instance exposed over the Postgres wire
 * protocol. Next.js runs multiple worker processes; each would otherwise open
 * its own PGlite over the same data dir (unsupported, causes divergence). With
 * the socket server, every worker + every script connects to one instance.
 *
 * Boots the DB, applies migrations, seeds demo data, then serves until killed.
 * Not for production — Phase F swaps OWNFLOW_DATABASE_URL for the Supabase URL.
 */
import { mkdirSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { __setSharedInstance } from "../src/core/db/pglite-driver";
import { runMigrations } from "./migrate";
import { seed } from "./seed";

const PORT = Number(process.env.OWNFLOW_DB_PORT ?? 5432);
const HOST = process.env.OWNFLOW_DB_HOST ?? "127.0.0.1";

function dataDir(): string {
  const dir = process.env.OWNFLOW_PGLITE_DIR ?? ".data/pglite";
  return isAbsolute(dir) ? dir : resolve(process.cwd(), dir);
}

async function main(): Promise<void> {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true });
  const db = await PGlite.create({ dataDir: dir });

  // Run migrations + seed directly against this instance before serving.
  process.env.OWNFLOW_DB_DRIVER = "pglite";
  __setSharedInstance(db);
  await runMigrations();
  if (process.env.OWNFLOW_SEED_DEMO !== "false") {
    await seed();
  }

  // Next.js runs several worker processes, each with its own small pool.
  // Queries are serialised globally by the query queue; we just need to allow
  // enough concurrent socket connections.
  const server = new PGLiteSocketServer({
    db,
    port: PORT,
    host: HOST,
    maxConnections: 100,
    idleTimeout: 0,
  });
  await server.start();
  console.log(`[db] PGlite serving on postgres://${HOST}:${PORT} (data: ${dir})`);

  const shutdown = async () => {
    console.log("[db] shutting down…");
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
