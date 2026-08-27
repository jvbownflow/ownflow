/**
 * Wipes and rebuilds the dev database. Requires the db server (npm run dev:db)
 * to be running — it connects over the wire, drops the public schema, then
 * re-applies migrations and demo seed.
 */
import { getDatabase, closeDatabase } from "../src/core/db/index";
import { runMigrations } from "./migrate";
import { seed } from "./seed";

async function reset(): Promise<void> {
  const db = getDatabase();
  await db.exec("drop schema if exists public cascade; create schema public;");
  console.log("Dropped and recreated schema public.");
  await runMigrations();
  await seed();
}

reset()
  .then(async () => {
    await closeDatabase();
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
