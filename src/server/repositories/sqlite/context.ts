import type Database from "better-sqlite3";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import type * as schema from "@/db/schema";

export type SqliteDb = BetterSQLite3Database<typeof schema>;

/**
 * Runs one piece of synchronous database work under the store's rules:
 * outside a transaction it waits its turn on the connection lock; inside one
 * it checks the transaction is still open.
 */
export type Run = <T>(work: () => T) => Promise<T>;

export interface SqliteContext {
  db: SqliteDb;
  /** The raw connection, for aggregate writes that must be atomic. */
  connection: Database.Database;
  run: Run;
}

export function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
