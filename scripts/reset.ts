/** Drops the local PGlite data directory and re-seeds. Dev only. */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { seed } from "./seed";
import { closeDatabase } from "../src/core/db/index";

const dir = process.env.OWNFLOW_PGLITE_DIR ?? ".data/pglite";

async function reset(): Promise<void> {
  if (dir && dir !== ":memory:") {
    await rm(join(process.cwd(), dir), { recursive: true, force: true });
    console.log(`Removed ${dir}`);
  }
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
