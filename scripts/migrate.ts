/**
 * Applies supabase/migrations/*.sql in order against the configured driver.
 * Tracks applied files in the schema_migrations table. Idempotent.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { getDatabase, closeDatabase } from "../src/core/db/index";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

export async function runMigrations(): Promise<string[]> {
  const db = getDatabase();
  await db.exec(`
    create table if not exists schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    );
  `);

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied = new Set(
    (await db.query<{ filename: string }>("select filename from schema_migrations")).rows.map(
      (r) => r.filename,
    ),
  );

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(join(MIGRATIONS_DIR, file), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query("insert into schema_migrations (filename) values ($1)", [file]);
    });
    newlyApplied.push(file);
  }
  return newlyApplied;
}

function isMain(url: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return url === new URL(`file://${entry.replace(/\\/g, "/")}`).href;
}

if (isMain(import.meta.url)) {
  runMigrations()
    .then(async (applied) => {
      console.log(
        applied.length ? `Applied:\n  ${applied.join("\n  ")}` : "No pending migrations.",
      );
      await closeDatabase();
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
