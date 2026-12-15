import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { loadEnv } from "./load-env";

loadEnv();

const file = process.env.DATABASE_URL ?? "./data/kothi-wise.db";
mkdirSync(dirname(file), { recursive: true });

const connection = new Database(file);
connection.pragma("journal_mode = WAL");
connection.pragma("foreign_keys = ON");

migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
connection.close();
console.log(`Migrations applied to ${file}`);
