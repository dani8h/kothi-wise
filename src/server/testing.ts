import { resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "@/db/schema";
import { createSqliteStore } from "./repositories/sqlite/store";
import { createServices } from "./services";

/**
 * A fresh, fully migrated in-memory database for one test.
 *
 * Built from the real migrations and the real repositories, so tests exercise
 * the same SQL the app runs — and never touch anything in data/.
 */
export function createTestEnvironment() {
  const connection = new Database(":memory:");
  const db = drizzle(connection, { schema });
  migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });

  const store = createSqliteStore(db, connection);
  return { connection, db, store, services: createServices(store) };
}

export type TestEnvironment = ReturnType<typeof createTestEnvironment>;

let counter = 0;

/** A user created straight through the repository, skipping bcrypt. */
export async function createTestUser(env: TestEnvironment, name?: string) {
  counter += 1;
  return env.store.users.create({
    name: name ?? `User ${counter}`,
    email: `user-${counter}-${Date.now()}@example.test`,
    passwordHash: "not-a-real-hash",
  });
}

export const sleep = (ms: number) =>
  new Promise<void>((resolveSleep) => setTimeout(resolveSleep, ms));
