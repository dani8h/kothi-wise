import { AsyncLocalStorage } from "node:async_hooks";
import type Database from "better-sqlite3";
import type { DataStore, Repositories } from "../types";
import { createActivityRepository } from "./activity";
import type { Run, SqliteContext, SqliteDb } from "./context";
import { createExpenseRepository } from "./expenses";
import { createGroupRepository, createMembershipRepository } from "./groups";
import { createInviteRepository } from "./invites";
import { createSettlementRepository } from "./settlements";
import { createUserRepository } from "./users";

/**
 * Why this file exists
 * --------------------
 * better-sqlite3 is synchronous, and its transactions refuse async callbacks.
 * The repository contract is async (so a Postgres implementation can satisfy
 * it), so the unit of work here opens the transaction by hand with
 * BEGIN/COMMIT and awaits the caller's work in between.
 *
 * That opens a gap: one SQLite connection is shared by every request, and a
 * transaction that awaits real I/O would let another request's queries run
 * on the connection mid-transaction — reading uncommitted rows, or having
 * its writes swept into someone else's commit. Two mechanisms close it:
 *
 *  1. A lock per connection. Every query outside a transaction, and every
 *     transaction as a whole, takes its turn. Nothing interleaves.
 *  2. A transaction scope (AsyncLocalStorage). Using the outer store from
 *     inside `transaction()` would wait on a lock the transaction holds — a
 *     deadlock — so it is rejected immediately with an explanation instead.
 */

class ConnectionLock {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => T | Promise<T>): Promise<T> {
    const result = this.tail.then(() => task());
    // The next task waits for this one whether it succeeded or failed.
    this.tail = result.catch(() => undefined);
    return result;
  }
}

/** One lock per connection, shared even if the store is created twice. */
const locks = new WeakMap<Database.Database, ConnectionLock>();

function lockFor(connection: Database.Database): ConnectionLock {
  let lock = locks.get(connection);
  if (!lock) {
    lock = new ConnectionLock();
    locks.set(connection, lock);
  }
  return lock;
}

interface TransactionScope {
  open: boolean;
}

const transactionScope = new AsyncLocalStorage<TransactionScope>();

export class StoreMisuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreMisuseError";
  }
}

function createRepositories(context: SqliteContext): Repositories {
  return {
    users: createUserRepository(context),
    groups: createGroupRepository(context),
    memberships: createMembershipRepository(context),
    invites: createInviteRepository(context),
    expenses: createExpenseRepository(context),
    settlements: createSettlementRepository(context),
    activity: createActivityRepository(context),
  };
}

export function createSqliteStore(
  db: SqliteDb,
  connection: Database.Database,
): DataStore {
  // Cascading deletes depend on this; never trust the caller to have set it.
  connection.pragma("foreign_keys = ON");

  const lock = lockFor(connection);

  const outsideTransaction: Run = (work) => {
    if (transactionScope.getStore()) {
      return Promise.reject(
        new StoreMisuseError(
          "The outer store was used inside store.transaction(). Use the `tx` " +
            "repositories passed to the callback, so the work stays inside " +
            "the transaction.",
        ),
      );
    }
    return lock.run(work);
  };

  const root = createRepositories({ db, connection, run: outsideTransaction });

  return {
    ...root,

    transaction(work) {
      if (transactionScope.getStore()) {
        return Promise.reject(
          new StoreMisuseError("Transactions cannot be nested."),
        );
      }

      return lock.run(async () => {
        const scope: TransactionScope = { open: true };

        const insideTransaction: Run = async (step) => {
          if (!scope.open) {
            throw new StoreMisuseError(
              "A `tx` repository was used after its transaction had finished.",
            );
          }
          return step();
        };

        const tx = createRepositories({ db, connection, run: insideTransaction });

        connection.exec("BEGIN IMMEDIATE");
        try {
          const result = await transactionScope.run(scope, () => work(tx));
          connection.exec("COMMIT");
          return result;
        } catch (error) {
          if (connection.inTransaction) connection.exec("ROLLBACK");
          throw error;
        } finally {
          scope.open = false;
        }
      });
    },
  };
}
