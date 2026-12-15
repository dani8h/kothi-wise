import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export function databaseFile(): string {
  // This is a runtime data path, not a module path — the bundler should not
  // try to trace it.
  return resolve(
    /* turbopackIgnore: true */ process.cwd(),
    process.env.DATABASE_URL ?? "./data/kothi-wise.db",
  );
}

function createConnection(): Database.Database {
  const file = databaseFile();
  mkdirSync(dirname(file), { recursive: true });
  const connection = new Database(file);
  connection.pragma("journal_mode = WAL");
  connection.pragma("foreign_keys = ON");
  return connection;
}

// Next.js hot-reloads modules in development; without this the process would
// leak a new SQLite handle on every reload.
const globalForDb = globalThis as unknown as {
  __kothiWiseSqlite?: Database.Database;
};

export const sqlite = globalForDb.__kothiWiseSqlite ?? createConnection();
if (process.env.NODE_ENV !== "production") {
  globalForDb.__kothiWiseSqlite = sqlite;
}

export const db = drizzle(sqlite, { schema });
export { schema };
