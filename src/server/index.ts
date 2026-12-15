/**
 * Composition root.
 *
 * The one place that decides which storage engine the app runs on. Swapping
 * SQLite for Postgres means changing the two lines below to build a Postgres
 * store instead; services, routes and pages are untouched.
 */

import { db, sqlite } from "@/db";
import { createSqliteStore } from "./repositories/sqlite/store";
import { createServices } from "./services";

export const store = createSqliteStore(db, sqlite);

export const services = createServices(store);

export * from "./services";
export { DomainError, isDomainError } from "./domain/errors";
